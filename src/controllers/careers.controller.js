import { directPool, query } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { sendCareerDecisionEmail } from "../services/email.service.js";

export const listPublicJobs = asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, slug, title, department, employment_type, work_mode, location,
            seniority, summary, description, responsibilities, requirements, benefits,
            published_at
       FROM careers WHERE status = 'published'
      ORDER BY published_at DESC, created_at DESC`,
  );
  sendSuccess(res, rows);
});

export const publicJob = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id, slug, title, department, employment_type, work_mode, location,
            seniority, summary, description, responsibilities, requirements, benefits,
            published_at
       FROM careers WHERE status = 'published' AND slug = $1 LIMIT 1`,
    [req.params.slug],
  );
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, rows[0]);
});

export const submitApplication = asyncHandler(async (req, res) => {
  const { rows: jobs } = await query(
    "SELECT id FROM careers WHERE slug = $1 AND status = 'published' LIMIT 1",
    [req.params.slug],
  );
  if (!jobs[0]) throw new AppError(404, "NOT_FOUND");
  const { rows: users } = await query(
    "SELECT id, email, email_verified_at FROM users WHERE id = $1 LIMIT 1",
    [req.auth.userId],
  );
  const user = users[0];
  if (!user || !user.email_verified_at) throw new AppError(403, "EMAIL_NOT_VERIFIED");

  const data = req.body;
  try {
    const { rows } = await query(
      `INSERT INTO career_applications
        (job_id, user_id, full_name, email, phone, location, linkedin_url, portfolio_url,
         github_url, resume_url, cover_letter, experience, privacy_notice_version)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING id, status, submitted_at`,
      [jobs[0].id, user.id, data.fullName, user.email, data.phone || null, data.location,
       data.linkedinUrl || null, data.portfolioUrl || null, data.githubUrl || null,
       data.resumeUrl || null, data.coverLetter || null, data.experience || null,
       data.privacyNoticeVersion],
    );
    sendSuccess(res, rows[0], 201);
  } catch (error) {
    if (error?.code === "23505") throw new AppError(409, "CONFLICT");
    throw error;
  }
});

export const adminListJobs = asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT c.*, count(a.id)::int AS application_count
       FROM careers c LEFT JOIN career_applications a ON a.job_id = c.id
      GROUP BY c.id ORDER BY c.updated_at DESC`,
  );
  sendSuccess(res, rows);
});

export const adminCreateJob = asyncHandler(async (req, res) => {
  const d = req.body;
  let rows;
  try {
    ({ rows } = await query(
    `INSERT INTO careers
      (slug,title,department,employment_type,work_mode,location,seniority,summary,description,
       responsibilities,requirements,benefits,status,created_by,published_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,CASE WHEN $13::varchar='published' THEN now() END)
     RETURNING *`,
    [d.slug,d.title,d.department,d.employmentType,d.workMode,d.location,d.seniority,d.summary,
     d.description,d.responsibilities,d.requirements,d.benefits,d.status,req.auth.userId],
    ));
  } catch (error) {
    if (error?.code === "23505") throw new AppError(409, "CONFLICT");
    throw error;
  }
  sendSuccess(res, rows[0], 201);
});

export const adminUpdateJob = asyncHandler(async (req, res) => {
  const d = req.body;
  let rows;
  try {
    ({ rows } = await query(
    `UPDATE careers SET slug=$1,title=$2,department=$3,employment_type=$4,work_mode=$5,
      location=$6,seniority=$7,summary=$8,description=$9,responsibilities=$10,
      requirements=$11,benefits=$12,status=$13,
      published_at=CASE WHEN $13::varchar='published' THEN COALESCE(published_at,now()) ELSE published_at END,
      updated_at=now()
      WHERE id=$14 RETURNING *`,
    [d.slug,d.title,d.department,d.employmentType,d.workMode,d.location,d.seniority,d.summary,
     d.description,d.responsibilities,d.requirements,d.benefits,d.status,req.params.id],
    ));
  } catch (error) {
    if (error?.code === "23505") throw new AppError(409, "CONFLICT");
    throw error;
  }
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, rows[0]);
});

export const adminCloseJob = asyncHandler(async (req, res) => {
  const { rows } = await query(
    "UPDATE careers SET status='closed', updated_at=now() WHERE id=$1 RETURNING id,status",
    [req.params.id],
  );
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, rows[0]);
});

export const adminListApplications = asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.job_id, a.user_id, a.full_name, a.email, a.phone, a.location,
            a.linkedin_url, a.portfolio_url, a.github_url, a.resume_url, a.cover_letter,
            a.experience, a.status, a.submitted_at, a.decided_at, a.decision_email_sent_at,
            a.anonymized_at, c.title AS job_title, c.slug AS job_slug,
            u.username AS account_username
       FROM career_applications a
       JOIN careers c ON c.id=a.job_id
       LEFT JOIN users u ON u.id=a.user_id
      ORDER BY a.submitted_at DESC`,
  );
  sendSuccess(res, rows);
});

export const adminDecideApplication = asyncHandler(async (req, res) => {
  let client = null;
  let stage = "database_connect";
  const lockKey = `career-application:${req.params.id}`;
  let locked = false;
  let inTransaction = false;
  try {
    client = await directPool.connect();
    stage = "advisory_lock";
    await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [lockKey]);
    locked = true;
    stage = "load_application";

    const { rows } = await client.query(
      `SELECT a.*, c.title AS job_title
         FROM career_applications a
         JOIN careers c ON c.id = a.job_id
        WHERE a.id = $1`,
      [req.params.id],
    );
    const application = rows[0];
    if (!application || application.anonymized_at) throw new AppError(404, "NOT_FOUND");

    const decision = req.body.decision;
    if (application.status !== "pending" && application.status !== decision) {
      throw new AppError(409, "CONFLICT");
    }
    if (application.decision_email_sent_at) {
      sendSuccess(res, {
        id: application.id,
        status: application.status,
        emailSent: true,
        alreadyProcessed: true,
      });
      return;
    }
    if (!application.email) throw new AppError(409, "CONFLICT");

    // Do not hold a database transaction open while waiting for the email provider.
    stage = "send_decision_email";
    await sendCareerDecisionEmail({
      to: application.email,
      username: application.full_name,
      jobTitle: application.job_title,
      approved: decision === "approved",
      locale: res.locals.locale,
    });

    stage = "begin_transaction";
    await client.query("BEGIN");
    inTransaction = true;
    if (decision === "approved") {
      if (application.user_id) {
        await client.query(
          "UPDATE users SET career_verified_at = COALESCE(career_verified_at, now()), updated_at = now() WHERE id = $1",
          [application.user_id],
        );
      }
      await client.query(
        `UPDATE career_applications
            SET status = 'approved',
                decided_at = COALESCE(decided_at, now()),
                decision_email_sent_at = now()
          WHERE id = $1 AND status = 'pending' AND anonymized_at IS NULL`,
        [application.id],
      );
    } else {
      await client.query(
        `UPDATE career_applications
            SET status = 'rejected',
                decided_at = COALESCE(decided_at, now()),
                user_id = NULL,
                full_name = NULL,
                email = NULL,
                phone = NULL,
                location = NULL,
                linkedin_url = NULL,
                portfolio_url = NULL,
                github_url = NULL,
                resume_url = NULL,
                cover_letter = NULL,
                experience = NULL,
                anonymized_at = now(),
                decision_email_sent_at = now()
          WHERE id = $1 AND status = 'pending' AND anonymized_at IS NULL`,
        [application.id],
      );
    }
    stage = "verify_decision";
    const updated = await client.query(
      "SELECT status, decision_email_sent_at FROM career_applications WHERE id = $1",
      [application.id],
    );
    if (!updated.rows[0] || updated.rows[0].status !== decision || !updated.rows[0].decision_email_sent_at) {
      throw new AppError(409, "CONFLICT");
    }
    stage = "commit_transaction";
    await client.query("COMMIT");
    inTransaction = false;
    stage = "send_response";
    sendSuccess(res, { id: application.id, status: decision, emailSent: true });
  } catch (error) {
    if (inTransaction && client) await client.query("ROLLBACK").catch(() => {});
    if (error && typeof error === "object") {
      error.operationContext = "career_decision";
      error.operationStage = stage;
    }
    throw error;
  } finally {
    if (client && locked) {
      await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockKey]).catch(() => {});
    }
    client?.release();
  }
});
