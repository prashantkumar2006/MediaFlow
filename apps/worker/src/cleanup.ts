import { DeleteObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import type { PrismaClient } from "@prisma/client";

export async function cleanupExpiredMedia(prisma: PrismaClient, s3: S3Client): Promise<{ deletedCount: number }> {
  const now = new Date();
  const expiredFiles = await prisma.mediaFile.findMany({
    where: {
      deletedAt: null,
      expiresAt: { lt: now }
    },
    take: 200
  });

  let deletedCount = 0;
  for (const file of expiredFiles) {
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: file.bucket, Key: file.objectKey }));
    } catch {
      // Object may already be absent; still mark soft-deleted in DB so quota is released
    }
    await prisma.mediaFile.update({
      where: { id: file.id },
      data: { deletedAt: now }
    });
    deletedCount++;
  }

  // Clean up revoked/expired sessions older than 30 days
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000);
  await prisma.userSession.deleteMany({
    where: { expiresAt: { lt: thirtyDaysAgo } }
  });

  return { deletedCount };
}
