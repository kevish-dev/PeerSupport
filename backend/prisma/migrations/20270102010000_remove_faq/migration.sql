-- The help directory now uses frontend/lib/mentorshipAnswers.js.
-- This permanently removes any remaining database-only questions and answers.
DROP TABLE IF EXISTS "Faq";
