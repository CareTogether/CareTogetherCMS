import { describe, expect, it } from 'vitest';
import { CombinedFamilyInfo, Permission, V1Referral } from '../GeneratedClient';
import { buildFamilyDocumentRowsV2 } from './familyDocumentsViewModelV2';

const familyDocument = (id: string, name: string, day: number) => ({
  uploadedDocumentId: id,
  uploadedFileName: name,
  timestampUtc: `2026-01-0${day}T00:00:00Z`,
  userId: 'uploader',
});

const family = CombinedFamilyInfo.fromJS({
  family: { id: 'family' },
  uploadedDocuments: [
    familyDocument('image', 'photo.png', 2),
    familyDocument('word', 'report.docx', 1),
  ],
});

const referral = V1Referral.fromJS({
  referralId: 'referral',
  title: 'Intake',
  uploadedDocuments: [familyDocument('ref-image', 'intake.png', 3)],
});

function permissionsFor(read: boolean, remove: boolean) {
  return (permission: Permission) =>
    permission === Permission.ReadFamilyDocuments
      ? read
      : permission === Permission.DeleteFamilyDocuments
        ? remove
        : true;
}

function familyRowFlags(read: boolean, remove: boolean) {
  return buildFamilyDocumentRowsV2({
    family,
    permissions: permissionsFor(read, remove),
  }).map((row) => [row.uploadedFileName, row.permissionFlags]);
}

describe('buildFamilyDocumentRowsV2 permission flags', () => {
  it('hides content access without read permission', () => {
    expect(familyRowFlags(false, false)).toEqual([
      [
        'photo.png',
        { canDelete: false, canDownload: false, canPreview: false },
      ],
      [
        'report.docx',
        { canDelete: false, canDownload: false, canPreview: false },
      ],
    ]);
  });

  it('keeps delete permission independent of read permission', () => {
    expect(familyRowFlags(false, true)).toEqual([
      ['photo.png', { canDelete: true, canDownload: false, canPreview: false }],
      [
        'report.docx',
        { canDelete: true, canDownload: false, canPreview: false },
      ],
    ]);
  });

  it('previews only supported file types when content is readable', () => {
    expect(familyRowFlags(true, false)).toEqual([
      ['photo.png', { canDelete: false, canDownload: true, canPreview: true }],
      [
        'report.docx',
        { canDelete: false, canDownload: true, canPreview: false },
      ],
    ]);
  });

  it('lists referral documents newest first and never allows deleting them', () => {
    const rows = buildFamilyDocumentRowsV2({
      family,
      referrals: [referral],
      permissions: permissionsFor(true, true),
    });

    expect(rows.map((row) => [row.sourceLabel, row.uploadedFileName])).toEqual([
      ['Referral: Intake', 'intake.png'],
      ['Family', 'photo.png'],
      ['Family', 'report.docx'],
    ]);
    expect(rows[0].permissionFlags.canDelete).toBe(false);
  });
});
