import dotenv from 'dotenv'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'
import { existsSync } from 'fs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 兼容源码开发（config/../.env）和编译后运行（dist/config/../../.env）
const envPath = [
  resolve(__dirname, '../.env'), // 源码位置
  resolve(__dirname, '../../.env'), // 编译后位置
  resolve(process.cwd(), '.env'), // 运行目录
].find((p) => existsSync(p))
if (envPath) dotenv.config({ path: envPath })

/** 解析 Origin 白名单：环境变量优先，开发环境附带安全默认值 */
function resolveAllowedOrigins(): string[] {
  const fromEnv = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const port = parseInt(process.env.SERVER_PORT || '5173', 10) || 5173
  const defaults = [`http://localhost:${port}`, `https://localhost:${port}`, `http://127.0.0.1:${port}`, `https://127.0.0.1:${port}`]

  // 生产环境：仅使用 ALLOWED_ORIGINS；未配置时退回同源默认端口，避免空数组
  if (process.env.NODE_ENV === 'production') {
    return fromEnv.length > 0 ? fromEnv : defaults
  }

  // 开发/测试：默认本机 + 环境变量扩展
  return Array.from(new Set([...defaults, ...fromEnv]))
}

/**
 * JWT 密钥不再内置默认值：
 * 硬编码兜底会让所有部署（含生产）共用同一个公开密钥，等于没有密钥。
 * 开发/生产必须通过 .env 显式提供 ≥32 位随机串；测试进程用进程内随机密钥，
 * 既能在同一进程内签发与验签，又不会把密钥写进仓库或磁盘。
 */
const isTestEnv = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true'
const configuredJwtSecret = (process.env.JWT_SECRET ?? '').trim()

if (configuredJwtSecret.length < 32 && !isTestEnv) {
  console.error(
    'FATAL: JWT_SECRET 未配置或长度不足 32 位，拒绝启动。\n' +
      "生成方式：node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"\n" +
      '把结果写入 server/.env 的 JWT_SECRET= 后重启。',
  )
  process.exit(1)
}

const jwtSecret = configuredJwtSecret.length >= 32 ? configuredJwtSecret : randomBytes(32).toString('hex')

const config = {
  server: {
    // 开发默认 5173（与 Playwright/E2E 一致）；生产可通过环境变量覆盖为 3000
    port: parseInt(process.env.SERVER_PORT || '5173', 10) || 5173,
  },
  app: {
    nodeEnv: process.env.NODE_ENV || 'development',
    // Origin 白名单（CORS + CSRF 纵深防御），通过 ALLOWED_ORIGINS 配置，禁止硬编码内网 IP
    allowedOrigins: resolveAllowedOrigins(),
    // AI 代码注入开关：生产默认关闭，仅平台超管开启
    aiAssistantEnabled: process.env.AI_INJECTOR_ENABLED === 'true',
    // 自签名证书：开发默认 true；生产由 NODE_ENV=production 触发校验
    useSelfSignedCert: process.env.USE_SELF_SIGNED_CERT !== 'false',
  },
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10) || 3306,
    name: process.env.DB_NAME || 'vue_admin',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '123456',
    dialect: 'mysql' as const,
  },
  jwt: {
    secret: jwtSecret,
    expiresIn: '7d',
  },
  redis: {
    enabled: process.env.REDIS_ENABLED === 'true',
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
}

export default config
