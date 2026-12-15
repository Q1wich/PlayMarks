import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export async function openDemoDatabase() {
    const db = new PGlite();
    const paths = [
        '../../database/migrations/001_profiles_and_catalog.sql',
        '../../database/migrations/002_reviews_and_moderation.sql',
        './demo-fixtures.sql',
    ];
    try {
        await db.waitReady;
        await db.exec('CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);');
        for (const path of paths) {
            await db.exec(await readFile(new URL(path, import.meta.url), 'utf8'));
        }
        return db;
    } catch (error) {
        await db.close();
        throw error;
    }
}
