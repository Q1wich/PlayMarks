import { once } from 'node:events';
import { createPlatformServices } from './playmarks-assets.js';
import { createProfileFeaturesRouter } from './profile-features.js';
import { createReportFeaturesRouter } from './report-features.js';
import { createCatalogAdminRouter } from './catalog-admin.js';
import { createUserAdminRouter } from './user-admin.js';
import { createAuditRouter } from './audit.js';
import { createApp } from './app.js';
import { openReviewDatabase } from './review-db.js';
import { createReviewPublisher, createReviewOwnerActions } from './review-publish.js';
import { openProfileDatabase } from './profile-db.js';
import { createAuthVerifier, createProfileStore } from './profile.js';
import { openDemoDatabase } from './demo-db.js';
import { DatabaseConfigError, databaseErrorCode, openPostgresDatabase } from './postgres-db.js';

async function main() {
    const mode = process.argv[2] ?? 'demo';
    if (!['demo', 'supabase'].includes(mode)) throw new DatabaseConfigError('Mode must be demo or supabase.');
    const host = '127.0.0.1';
    const port = Number(process.env.PORT ?? 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new DatabaseConfigError('PORT must be an integer from 1 to 65535.');
    }

    const demo = mode === 'demo';
    const db = demo ? await openDemoDatabase() : await openPostgresDatabase();
    const logger = demo ? console : {
        error: error => console.error('Catalog query failed (' + databaseErrorCode(error) + ').'),
    };
    let profileDb, profile, reviewDb, reviewPublication, featuresDb;
    const featureRouters=[];
    async function closeDatabases() {
        const results = await Promise.allSettled([db.close(), ...(profileDb ? [profileDb.close()] : []), ...(reviewDb ? [reviewDb.close()] : []), ...(featuresDb ? [featuresDb.close()] : [])]);
        const failed = results.find(result => result.status === 'rejected');
        if (failed) throw failed.reason;
    }
    try {
        if (!demo && (process.env.SUPABASE_PROFILE_DB_PASSWORD || process.env.SUPABASE_AUTH_PUBLISHABLE_KEY)) {
            if (!process.env.SUPABASE_PROFILE_DB_PASSWORD || !process.env.SUPABASE_AUTH_PUBLISHABLE_KEY) {
                throw new DatabaseConfigError('Set both SUPABASE_PROFILE_DB_PASSWORD and SUPABASE_AUTH_PUBLISHABLE_KEY.');
            }
            profileDb = await openProfileDatabase();
            profile = {
                verifyAccessToken: createAuthVerifier({ projectRef: profileDb.projectRef,
                    publishableKey: process.env.SUPABASE_AUTH_PUBLISHABLE_KEY }),
                profiles: createProfileStore(profileDb.withTransaction),
            };
        }
        if (!demo && process.env.SUPABASE_REVIEW_DB_PASSWORD) {
            if (!profile) throw new DatabaseConfigError('Review publication requires Supabase Auth and profile configuration.');
            reviewDb = await openReviewDatabase();
            reviewPublication = { verifyAccessToken: profile.verifyAccessToken, publish: createReviewPublisher(reviewDb), owner: createReviewOwnerActions(reviewDb) };
        }
        if (!demo && process.env.SUPABASE_PLAYMARKS_DB_PASSWORD) {
            if (!profile) throw new DatabaseConfigError('PlayMarks features require Supabase Auth and profile configuration.');
            featuresDb = await openPostgresDatabase({ env:{ ...process.env, SUPABASE_DB_USER:'playmarks_write.'+profileDb.projectRef,
                SUPABASE_DB_PASSWORD:process.env.SUPABASE_PLAYMARKS_DB_PASSWORD } });
            const platform=process.env.SUPABASE_PLAYMARKS_SECRET_KEY ? createPlatformServices({
                projectRef:profileDb.projectRef, secret:process.env.SUPABASE_PLAYMARKS_SECRET_KEY,
            }) : {};
            const args={ db:featuresDb, verifyAccessToken:profile.verifyAccessToken, ...platform };
            featureRouters.push(createProfileFeaturesRouter(args),createReportFeaturesRouter(args),createCatalogAdminRouter(args),createUserAdminRouter(args),createAuditRouter(args));
        }
    } catch (error) {
        await closeDatabases().catch(() => {});
        throw error;
    }
    const server = createApp(db, { logger, profile, reviewPublication, featureRouters }).listen(port, host);
    try {
        await once(server, 'listening');
    } catch (error) {
        await closeDatabases().catch(() => {});
        throw error;
    }
    console.log((demo ? 'Demo catalog (PGlite)' : 'Supabase catalog') + ': http://' + host + ':' + port + '/api/games');

    let closing = false;
    function shutdown() {
        if (closing) return;
        closing = true;
        server.close(() => {
            closeDatabases().catch(error => {
                logger.error(error);
                process.exitCode = 1;
            });
        });
    }
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
}
try {
    await main();
} catch (error) {
    console.error(error instanceof DatabaseConfigError
        ? error.message
        : 'Catalog could not start (' + databaseErrorCode(error) + '). Check your connection or PORT.');
    process.exitCode = 1;
}
