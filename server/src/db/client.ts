import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

fs.mkdirSync(path.dirname(env.dbPath), { recursive: true });

export const db = new DatabaseSync(env.dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

type Row = Record<string, unknown>;

function countRows(table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as unknown as Row;
  return Number(row.c);
}

function seedIfEmpty() {
  if (countRows('restaurants') > 0) return;

  const datasetDir = path.resolve(__dirname, '..', '..', env.datasetDir);
  const restaurants = JSON.parse(fs.readFileSync(path.join(datasetDir, 'restaurants.json'), 'utf8'));
  const dishes = JSON.parse(fs.readFileSync(path.join(datasetDir, 'dishes.json'), 'utf8'));

  const insertRestaurant = db.prepare(
    `INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertDish = db.prepare(
    `INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  db.exec('BEGIN');
  try {
    for (const r of restaurants) {
      insertRestaurant.run(
        r.id,
        r.name,
        r.city,
        r.cuisine,
        r.description,
        r.lat,
        r.lng,
        r.rating,
        r.open_hours,
        r.is_open ? 1 : 0,
        r.price_band,
      );
    }
    for (const d of dishes) {
      insertDish.run(
        d.id,
        d.restaurant_id,
        d.name,
        d.veg_type,
        d.jain_friendly ? 1 : 0,
        d.spice_level,
        JSON.stringify(d.allergens ?? []),
        d.price,
        d.prep_minutes,
        d.rating,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  console.log(`Seeded ${restaurants.length} restaurants and ${dishes.length} dishes from ${datasetDir}`);
}

seedIfEmpty();
