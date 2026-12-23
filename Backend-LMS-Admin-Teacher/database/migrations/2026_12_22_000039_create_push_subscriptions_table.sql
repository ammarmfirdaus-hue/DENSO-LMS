-- Creates dbo.push_subscriptions to store browser Web Push (VAPID) subscriptions per user/device.
IF OBJECT_ID(N'dbo.push_subscriptions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.push_subscriptions (
    subscription_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    user_npk VARCHAR(50) NOT NULL,
    user_role VARCHAR(20) NOT NULL CHECK (user_role IN ('admin', 'teacher', 'reviewer', 'student')),
    endpoint NVARCHAR(1000) NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    user_agent NVARCHAR(300) NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );

  CREATE UNIQUE INDEX UQ_push_subscriptions_endpoint
    ON dbo.push_subscriptions (endpoint);

  CREATE INDEX IX_push_subscriptions_user
    ON dbo.push_subscriptions (user_role, user_npk);
END;
GO

