-- Allow storing combined multi-booking invoices as a document type
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'COMBINED_INVOICE';
