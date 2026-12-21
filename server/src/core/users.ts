import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db/client.js';
import { cityCenter, jitter } from '../lib/geo.js';
import { AppError } from '../lib/errors.js';
import { signToken } from '../lib/auth.js';
import type { Diet, UserRow } from './types.js';

export interface PublicProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: Diet;
  allergens: string[];
  defaultBudget: number;
}

function toPublicProfile(row: UserRow): PublicProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    address: row.address,
    city: row.city,
    diet: row.diet,
    allergens: JSON.parse(row.allergens),
    defaultBudget: row.default_budget,
  };
}

const VALID_DIETS: Diet[] = ['veg', 'nonveg', 'jain', 'eggetarian'];

function assertValidDiet(diet: string): asserts diet is Diet {
  if (!VALID_DIETS.includes(diet as Diet)) {
    throw new AppError('INVALID_INPUT', `diet must be one of ${VALID_DIETS.join(', ')}`, 400);
  }
}

export interface SignupInput {
  email: string;
  password: string;
  name: string;
  address: string;
  city: string;
  diet: string;
  allergens?: string[];
  defaultBudget?: number;
}

function createUser(input: {
  email: string;
  password: string;
  name: string;
  address: string;
  city: string;
  diet: Diet;
  allergens: string[];
  defaultBudget: number;
  isEval: boolean;
}): { profile: PublicProfile; token: string } {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(input.email);
  if (existing) throw new AppError('EMAIL_IN_USE', 'An account with this email already exists', 409);

  const center = cityCenter(input.city);
  const id = randomUUID();
  const passwordHash = bcrypt.hashSync(input.password, 10);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, address, city, lat, lng, diet, allergens, default_budget, is_eval, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.email,
    passwordHash,
    input.name,
    input.address,
    input.city,
    jitter(center.lat),
    jitter(center.lng),
    input.diet,
    JSON.stringify(input.allergens),
    input.defaultBudget,
    input.isEval ? 1 : 0,
    now,
  );

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow;
  return { profile: toPublicProfile(row), token: signToken(id) };
}

export function signup(input: SignupInput): { profile: PublicProfile; token: string } {
  assertValidDiet(input.diet);
  if (!input.email || !input.password || !input.name || !input.address || !input.city) {
    throw new AppError('INVALID_INPUT', 'email, password, name, address and city are required', 400);
  }
  return createUser({
    email: input.email,
    password: input.password,
    name: input.name,
    address: input.address,
    city: input.city,
    diet: input.diet,
    allergens: input.allergens ?? [],
    defaultBudget: input.defaultBudget ?? 500,
    isEval: false,
  });
}

export function login(email: string, password: string): { profile: PublicProfile; token: string } {
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as unknown as UserRow | undefined;
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new AppError('INVALID_CREDENTIALS', 'Invalid email or password', 401);
  }
  return { profile: toPublicProfile(row), token: signToken(row.id) };
}

export interface EvalProfileInput {
  diet: string;
  allergens?: string[];
  city: string;
  budget?: number;
}

/** Backs POST /api/eval/token: a fresh, isolated user per test run. */
export function createEvalUser(input: EvalProfileInput): { token: string; profile: PublicProfile } {
  assertValidDiet(input.diet);
  if (!input.city) throw new AppError('INVALID_INPUT', 'city is required', 400);
  const suffix = randomUUID().slice(0, 8);
  const { profile, token } = createUser({
    email: `eval-${suffix}@twiggy.test`,
    password: randomUUID(),
    name: `Eval User ${suffix}`,
    address: `${input.city} test address`,
    city: input.city,
    diet: input.diet,
    allergens: input.allergens ?? [],
    defaultBudget: input.budget ?? 500,
    isEval: true,
  });
  return { token, profile };
}

export function getProfile(userId: string): PublicProfile {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow | undefined;
  if (!row) throw new AppError('UNAUTHORIZED', 'User not found', 401);
  return toPublicProfile(row);
}

export function getUserRow(userId: string): UserRow {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow | undefined;
  if (!row) throw new AppError('UNAUTHORIZED', 'User not found', 401);
  return row;
}
