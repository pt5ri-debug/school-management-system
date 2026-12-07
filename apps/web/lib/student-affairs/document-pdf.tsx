import 'server-only';
import fs from 'node:fs';
import React from 'react';
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { SecurityError } from '../security/errors';
import type { OfficialDocumentSnapshot } from './document-types';

let registeredFontPath: string | null = null;

function fontPath(): string {
  const candidates = [
    process.env.PDF_FONT_PATH,
    'C:\\Windows\\Fonts\\arial.ttf',
    'C:\\Windows\\Fonts\\tahoma.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf',
  ].filter((value): value is string => Boolean(value));
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new SecurityError(
      503,
      'pdf_font_unavailable',
      'A local font supporting Arabic is required to generate official documents',
    );
  }
  return found;
}

function ensureFont(): string {
  const path = fontPath();
  if (registeredFontPath !== path) {
    Font.register({ family: 'OfficialDocument', src: path });
    registeredFontPath = path;
  }
  return path;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingHorizontal: 46,
    paddingBottom: 48,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: '#1c2520',
    lineHeight: 1.5,
  },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: '#1c2520',
    paddingBottom: 10,
    marginBottom: 18,
  },
  title: { fontSize: 17, fontWeight: 'bold', textAlign: 'center', marginBottom: 4 },
  subtitle: { fontSize: 9, textAlign: 'center', color: '#52635a' },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  meta: { fontSize: 8, color: '#52635a' },
  section: { marginBottom: 14 },
  label: { fontSize: 8, textTransform: 'uppercase', color: '#52635a', marginBottom: 2 },
  value: { fontSize: 11 },
  body: { fontSize: 11, lineHeight: 1.7, marginTop: 10 },
  arabic: {
    fontFamily: 'OfficialDocument',
    fontSize: 12,
    lineHeight: 1.9,
    textAlign: 'right',
    direction: 'rtl',
  },
  arabicTitle: {
    fontFamily: 'OfficialDocument',
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'right',
    direction: 'rtl',
    marginTop: 8,
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 46,
    right: 46,
    borderTopWidth: 1,
    borderTopColor: '#c8d1cc',
    paddingTop: 8,
  },
  footerText: { fontSize: 7, color: '#52635a', textAlign: 'center' },
  revoked: { color: '#9d1c1c', fontWeight: 'bold', textAlign: 'center', marginTop: 8 },
});

export async function renderOfficialDocumentPdf(
  snapshot: OfficialDocumentSnapshot,
): Promise<Buffer> {
  ensureFont();
  const document = (
    <Document
      title={`${snapshot.titleEn} ${snapshot.documentNumber}`}
      author="School Management System"
      subject={snapshot.documentType}
      creator="School Management System"
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>{snapshot.titleEn}</Text>
          <Text style={styles.subtitle}>School Management System · نظام إدارة المدرسة</Text>
          <Text style={styles.arabicTitle}>{snapshot.titleAr}</Text>
        </View>
        <View style={styles.row}>
          <View>
            <Text style={styles.label}>Document number</Text>
            <Text style={styles.value}>{snapshot.documentNumber}</Text>
          </View>
          <View>
            <Text style={styles.label}>Issue date</Text>
            <Text style={styles.value}>{snapshot.issueDate}</Text>
          </View>
          <View>
            <Text style={styles.label}>Verification code</Text>
            <Text style={styles.value}>{snapshot.verificationCode}</Text>
          </View>
        </View>
        <View style={styles.section}>
          <Text style={styles.label}>Student</Text>
          <Text style={styles.value}>
            {snapshot.studentNameEn} · {snapshot.studentNumber}
          </Text>
          <Text style={styles.arabic}>
            {snapshot.studentNameAr} · {snapshot.studentNumber}
          </Text>
        </View>
        <View style={styles.section}>
          <Text style={styles.label}>Branch</Text>
          <Text style={styles.value}>{snapshot.branchNameEn}</Text>
          <Text style={styles.arabic}>{snapshot.branchNameAr}</Text>
        </View>
        {snapshot.recipient ? (
          <View style={styles.section}>
            <Text style={styles.label}>Recipient</Text>
            <Text style={styles.value}>{snapshot.recipient}</Text>
          </View>
        ) : null}
        {snapshot.destination ? (
          <View style={styles.section}>
            <Text style={styles.label}>Destination</Text>
            <Text style={styles.value}>{snapshot.destination}</Text>
          </View>
        ) : null}
        <Text style={styles.body}>{snapshot.bodyEn}</Text>
        <Text style={styles.arabic}>{snapshot.bodyAr}</Text>
        {snapshot.effectiveDate ? (
          <View style={styles.section}>
            <Text style={styles.label}>Effective date</Text>
            <Text style={styles.value}>{snapshot.effectiveDate}</Text>
          </View>
        ) : null}
        {snapshot.status !== 'ISSUED' ? (
          <Text style={styles.revoked}>DOCUMENT STATUS: {snapshot.status}</Text>
        ) : null}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            {snapshot.documentNumber} · {snapshot.verificationCode} · Generated locally. Verify
            through the school office before relying on this document.
          </Text>
        </View>
      </Page>
    </Document>
  );
  return Buffer.from(await renderToBuffer(document));
}
