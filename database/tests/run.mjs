import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

try {
    await db.waitReady;
    const version = await db.query("SELECT current_setting('server_version') AS server_version");
    console.log(`PostgreSQL ${version.rows[0].server_version} (in-memory PGlite)`);
    await db.exec('CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);');

    for (const file of ['001_profiles_and_catalog.sql', '002_reviews_and_moderation.sql']) {
        await db.exec(read(`../migrations/${file}`));
        console.log(`Applied ${file}`);
    }

    let total = 0;
    for (const [file, expected] of [
        ['001_profiles_and_catalog.test.sql', 34],
        ['002_reviews_and_moderation.test.sql', 47],
    ]) {
        let passed = 0;
        await db.exec(read(file), {
            onNotice(notice) {
                if (notice.message?.startsWith('PASS ')) {
                    passed++;
                    console.log(notice.message);
                }
            },
        });
        if (passed !== expected) throw new Error(`${file}: ${passed}/${expected} checks passed`);
        total += passed;
        console.log(`${file}: ${passed}/${expected}`);
    }
    console.log(`TOTAL: ${total}/${total} checks passed`);
} catch (error) {
    console.error(error.message, error.code ?? '', error.detail ?? '', error.where ?? '');
    process.exitCode = 1;
} finally {
    await db.close();
}
