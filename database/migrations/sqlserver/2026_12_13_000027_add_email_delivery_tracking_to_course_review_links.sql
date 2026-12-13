-- Track deep email delivery validation results on course_review_links
IF COL_LENGTH('dbo.course_review_links', 'recipient_email') IS NULL
  ALTER TABLE dbo.course_review_links ADD recipient_email NVARCHAR(254) NULL;
IF COL_LENGTH('dbo.course_review_links', 'email_delivery_status') IS NULL
  ALTER TABLE dbo.course_review_links ADD email_delivery_status VARCHAR(30) NULL;
IF COL_LENGTH('dbo.course_review_links', 'email_message_id') IS NULL
  ALTER TABLE dbo.course_review_links ADD email_message_id NVARCHAR(255) NULL;
IF COL_LENGTH('dbo.course_review_links', 'email_smtp_response') IS NULL
  ALTER TABLE dbo.course_review_links ADD email_smtp_response NVARCHAR(500) NULL;
IF COL_LENGTH('dbo.course_review_links', 'email_mx_hosts') IS NULL
  ALTER TABLE dbo.course_review_links ADD email_mx_hosts NVARCHAR(500) NULL;
IF COL_LENGTH('dbo.course_review_links', 'email_error') IS NULL
  ALTER TABLE dbo.course_review_links ADD email_error NVARCHAR(1000) NULL;
IF COL_LENGTH('dbo.course_review_links', 'email_sent_at') IS NULL
  ALTER TABLE dbo.course_review_links ADD email_sent_at DATETIME2 NULL;

