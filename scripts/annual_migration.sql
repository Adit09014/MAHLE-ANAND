-- ============================================================
--  PROJECT AWARD — Annual Awards Feature Migration Script
--  Run this script in SSMS on the [Rewards] database BEFORE
--  deploying the updated Annual Awards application code.
--  Existing Monthly tables (Cycles, Points, Employees, etc.)
--  are completely untouched.
-- ============================================================

USE [Rewards];
GO

-- ============================================================
-- TABLE 1: dbo.AnnualCycles (Once-a-Year Annual Award Cycle)
-- ============================================================
IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = 'AnnualCycles'
)
BEGIN
    CREATE TABLE dbo.AnnualCycles (
        CycleKey    NVARCHAR(20)    NOT NULL,   -- e.g. 'ANNUAL-2026'
        DataJSON    NVARCHAR(MAX)   NOT NULL,   -- Annual cycle state, nominations, CFT projects, endorsements, judges, scores
        UpdatedAt   DATETIME2       NOT NULL DEFAULT GETDATE(),
        CONSTRAINT PK_AnnualCycles PRIMARY KEY (CycleKey)
    );
    PRINT 'Created table: dbo.AnnualCycles';
END
ELSE
BEGIN
    PRINT 'Table dbo.AnnualCycles already exists — skipped.';
END
GO

-- ============================================================
-- TABLE 2: dbo.AnnualAttachments (Annual Mail / Screenshot Proofs)
-- ============================================================
IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = 'AnnualAttachments'
)
BEGIN
    CREATE TABLE dbo.AnnualAttachments (
        AttachmentId    NVARCHAR(80)    NOT NULL,
        CycleKey        NVARCHAR(20)    NOT NULL,   -- e.g. 'ANNUAL-2026'
        NominationId    NVARCHAR(80)    NOT NULL,
        FileName        NVARCHAR(255)   NULL,
        MimeType        NVARCHAR(100)   NULL,
        ImageData       NVARCHAR(MAX)   NOT NULL,   -- Compressed Base64 Data URL
        UploadedAt      DATETIME2       NOT NULL DEFAULT GETDATE(),
        CONSTRAINT PK_AnnualAttachments PRIMARY KEY (AttachmentId)
    );
    PRINT 'Created table: dbo.AnnualAttachments';
END
ELSE
BEGIN
    PRINT 'Table dbo.AnnualAttachments already exists — skipped.';
END
GO

-- ============================================================
-- INDEXES
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AnnualAttachments_CycleKey')
    CREATE INDEX IX_AnnualAttachments_CycleKey ON dbo.AnnualAttachments (CycleKey);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AnnualAttachments_NominationId')
    CREATE INDEX IX_AnnualAttachments_NominationId ON dbo.AnnualAttachments (NominationId);
GO

-- ============================================================
-- PERMISSIONS (Grant to app database user [Rewards] if present)
-- ============================================================
IF EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'Rewards')
BEGIN
    GRANT SELECT, INSERT, UPDATE, DELETE ON dbo.AnnualCycles TO [Rewards];
    GRANT SELECT, INSERT, UPDATE, DELETE ON dbo.AnnualAttachments TO [Rewards];
    PRINT 'Granted table permissions on AnnualCycles and AnnualAttachments to [Rewards].';
END
GO

PRINT '=== Annual Awards Migration Complete ===';
GO
