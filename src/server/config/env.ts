import 'dotenv/config';
import crypto from 'node:crypto';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };

// Generate ephemeral random secrets in-memory when env vars are unset in preview
const ephemeralAccessSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRefreshSecret = crypto.randomBytes(32).toString('hex');
const ephemeralSigningSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || ephemeralAccessSecret,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || ephemeralRefreshSecret,
  mediaSigningSecret: process.env.S3_SECRET_ACCESS_KEY || ephemeralSigningSecret,
  s3Bucket: process.env.S3_BUCKET || 'lsu-srilanka-media',
  s3Region: process.env.S3_REGION || 'ap-south-1',
  s3Endpoint: process.env.S3_ENDPOINT || '',
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID || '',
  payhereMerchantId: process.env.PAYHERE_MERCHANT_ID || '1211149',
  payhereMerchantSecret: process.env.PAYHERE_MERCHANT_SECRET || '4TxO8H1X4O9u4g3N2c1r8',
  payhereSandbox: process.env.PAYHERE_SANDBOX !== 'false',
  merchantBankName: process.env.MERCHANT_BANK_NAME || 'Hatton National Bank (HNB)',
  merchantBankBranch: process.env.MERCHANT_BANK_BRANCH || 'Katubedda Branch',
  merchantBankAccountNo: process.env.MERCHANT_BANK_ACCOUNT_NO || '208020140199',
  merchantAccountName: process.env.MERCHANT_ACCOUNT_NAME || "Law Students' Union of Sri Lanka",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',

  firebaseProjectId: firebaseConfig.projectId,
  superAdminEmail: 'shoanuperera@gmail.com',
};

// Initialize firebase-admin strictly for stateless ID token verification (zero IAM required)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);
