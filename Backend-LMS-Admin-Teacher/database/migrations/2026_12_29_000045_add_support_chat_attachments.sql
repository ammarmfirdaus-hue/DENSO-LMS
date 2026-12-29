IF OBJECT_ID(N'dbo.support_chat_messages', N'U') IS NOT NULL
    AND COL_LENGTH(N'dbo.support_chat_messages', N'attachment_path') IS NULL
BEGIN
    ALTER TABLE dbo.support_chat_messages
        ADD attachment_path NVARCHAR(260) NULL;
END
GO
