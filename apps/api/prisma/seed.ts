import { PrismaClient, UserRoleName, PlanTierEnum, IntegrationStatusEnum } from "@prisma/client";
import argon2 from "argon2";
import { PLATFORM_REGISTRY } from "@mediaflow/shared";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding MediaFlow database...");

  // 1. Roles & Permissions
  const roleDefs: Array<{ name: UserRoleName; description: string }> = [
    { name: "USER", description: "Standard registered MediaFlow user" },
    { name: "SUPPORT", description: "Support staff managing tickets" },
    { name: "ADMIN", description: "Platform administrator" },
    { name: "SUPER_ADMIN", description: "Full system owner privileges" }
  ];

  for (const r of roleDefs) {
    await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: r
    });
  }

  const permKeys = [
    "users:read",
    "users:write",
    "jobs:read_all",
    "plans:manage",
    "tickets:manage",
    "platforms:manage",
    "announcements:manage",
    "audit:read"
  ];

  for (const key of permKeys) {
    await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key, description: `Permission for ${key}` }
    });
  }

  const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } });
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: "ADMIN" } });
  const supportRole = await prisma.role.findUniqueOrThrow({ where: { name: "SUPPORT" } });
  const allPerms = await prisma.permission.findMany();

  for (const perm of allPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: perm.id }
    });
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: adminRole.id, permissionId: perm.id }
    });
    if (perm.key === "tickets:manage" || perm.key === "users:read") {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: supportRole.id, permissionId: perm.id } },
        update: {},
        create: { roleId: supportRole.id, permissionId: perm.id }
      });
    }
  }

  // 2. Platforms
  for (const p of PLATFORM_REGISTRY) {
    await prisma.platform.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        tagline: p.tagline,
        policyNote: p.policyNote
      },
      create: {
        slug: p.slug,
        name: p.name,
        tagline: p.tagline,
        integrationStatus: p.integrationStatus as IntegrationStatusEnum,
        policyNote: p.policyNote,
        isEnabled: true
      }
    });
  }

  await prisma.platform.upsert({
    where: { slug: "upload" },
    update: {},
    create: {
      slug: "upload",
      name: "Direct File Upload",
      tagline: "Process authorized files directly with FFmpeg",
      integrationStatus: "CONNECTED",
      policyNote: "Private storage with automatic retention deletion.",
      isEnabled: true
    }
  });

  // 3. Configurable Subscription Plans (INR)
  const plans: Array<{
    tier: PlanTierEnum;
    name: string;
    description: string;
    priceInrMonthly: number;
    priceInrYearly: number;
    dailyJobLimit: number;
    maxUploadSizeMb: number;
    storageQuotaMb: number;
    queuePriority: number;
    retentionHours: number;
    features: string[];
  }> = [
    {
      tier: "FREE",
      name: "Free",
      description: "Essential tools for personal, authorized media workflows.",
      priceInrMonthly: 0,
      priceInrYearly: 0,
      dailyJobLimit: 10,
      maxUploadSizeMb: 100,
      storageQuotaMb: 500,
      queuePriority: 5,
      retentionHours: 12,
      features: [
        "10 processing jobs per day",
        "100 MB max upload size",
        "500 MB temporary storage",
        "Standard queue priority",
        "12-hour file retention"
      ]
    },
    {
      tier: "PRO",
      name: "Pro",
      description: "Higher quotas, faster priority queues, and larger uploads for creators.",
      priceInrMonthly: 299,
      priceInrYearly: 2990,
      dailyJobLimit: 100,
      maxUploadSizeMb: 500,
      storageQuotaMb: 5120,
      queuePriority: 2,
      retentionHours: 48,
      features: [
        "100 processing jobs per day",
        "500 MB max upload size",
        "5 GB temporary storage",
        "Priority worker queue",
        "48-hour file retention",
        "STT transcription (when enabled)"
      ]
    },
    {
      tier: "PREMIUM",
      name: "Premium",
      description: "Built for studios, agencies, and high-volume authorized workflows.",
      priceInrMonthly: 799,
      priceInrYearly: 7990,
      dailyJobLimit: 500,
      maxUploadSizeMb: 2048,
      storageQuotaMb: 25600,
      queuePriority: 1,
      retentionHours: 168,
      features: [
        "500 processing jobs per day",
        "2 GB max upload size",
        "25 GB temporary storage",
        "Highest priority queue",
        "7-day file retention",
        "Priority email support"
      ]
    }
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { tier: plan.tier },
      update: { ...plan },
      create: { ...plan }
    });
  }

  // 4. Optional initial admin bootstrap from env (never hardcoded weak password)
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPass = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPass && !adminPass.startsWith("CHANGE_ME")) {
    const hash = await argon2.hash(adminPass, { type: argon2.argon2id });
    const admin = await prisma.user.upsert({
      where: { email: adminEmail },
      update: { roleId: superAdminRole.id },
      create: {
        email: adminEmail,
        passwordHash: hash,
        roleId: superAdminRole.id,
        emailVerifiedAt: new Date(),
        consentDataProcessing: true,
        consentAcceptedAt: new Date(),
        profile: {
          create: {
            fullName: "MediaFlow Administrator"
          }
        }
      }
    });
    console.log(`Bootstrapped admin user: ${admin.email}`);
  } else {
    console.log("Skipping admin user seed (set SEED_ADMIN_EMAIL and a strong SEED_ADMIN_PASSWORD).");
  }

  console.log("Seed completed.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
