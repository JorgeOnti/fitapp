import fs from 'node:fs';
import path from 'node:path';
import { EXERCISE_LIBRARY } from '../src/domain/library';
import { DEFAULT_SPORTS } from '../src/domain/sports';

function sqlStr(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function sqlNum(value: number | null): string {
  return value === null ? 'null' : String(value);
}

function sqlTextArray(values: readonly string[]): string {
  if (values.length === 0) return `'{}'::text[]`;
  return `array[${values.map(sqlStr).join(', ')}]::text[]`;
}

function sqlMuscleArray(values: readonly string[]): string {
  if (values.length === 0) return `'{}'::public.muscle_group[]`;
  return `array[${values.map(sqlStr).join(', ')}]::public.muscle_group[]`;
}

function buildSql(): string {
  const lines: string[] = [
    '-- =========================================================',
    '-- 0008_library_seed_v2.sql (GENERADO por scripts/gen-exercise-seed.ts)',
    '-- Reemplaza a 0006 (que queda congelado tal como se aplicó). Es idempotente (upsert).',
    '-- NO EDITAR A MANO. Editar src/domain/library.ts o sports.ts y regenerar.',
    '-- =========================================================',
    '',
    'insert into public.exercises (',
    '  id, owner_id, library_number, name, pattern, primary_muscle, secondary_muscles,',
    '  min_equipment, load_type, stress, increment_kg, increment_lb, technique_tips',
    ') values',
  ];

  EXERCISE_LIBRARY.forEach((ex, idx) => {
    const comma = idx === EXERCISE_LIBRARY.length - 1 ? '' : ',';
    lines.push(
      `  (${sqlStr(ex.id)}, null, ${ex.libraryNumber}, ${sqlStr(ex.name)}, ${sqlStr(ex.pattern)}, ${sqlStr(ex.primaryMuscle)}, ${sqlMuscleArray(ex.secondaryMuscles)}, ${sqlStr(ex.minEquipment)}, ${sqlStr(ex.loadType)}, ${sqlStr(JSON.stringify(ex.stress))}::jsonb, ${sqlNum(ex.incrementKg)}, ${sqlNum(ex.incrementLb)}, ${sqlTextArray(ex.techniqueTips)})${comma}`
    );
  });

  lines.push(
    'on conflict (id) do update set',
    '  library_number = excluded.library_number,',
    '  name = excluded.name,',
    '  pattern = excluded.pattern,',
    '  primary_muscle = excluded.primary_muscle,',
    '  secondary_muscles = excluded.secondary_muscles,',
    '  min_equipment = excluded.min_equipment,',
    '  load_type = excluded.load_type,',
    '  stress = excluded.stress,',
    '  increment_kg = excluded.increment_kg,',
    '  increment_lb = excluded.increment_lb,',
    '  technique_tips = excluded.technique_tips;',
    '',
    'insert into public.sports (',
    '  id, owner_id, name, emoji, impact, category, met_min, met_max',
    ') values'
  );

  DEFAULT_SPORTS.forEach((sp, idx) => {
    const comma = idx === DEFAULT_SPORTS.length - 1 ? '' : ',';
    lines.push(
      `  (${sqlStr(sp.id)}, null, ${sqlStr(sp.name)}, ${sqlStr(sp.emoji)}, ${sqlStr(sp.impact)}, ${sqlStr(sp.category)}, ${sp.metMin.toFixed(2)}, ${sp.metMax.toFixed(2)})${comma}`
    );
  });

  lines.push(
    'on conflict (id) do update set',
    '  name = excluded.name,',
    '  emoji = excluded.emoji,',
    '  impact = excluded.impact,',
    '  category = excluded.category,',
    '  met_min = excluded.met_min,',
    '  met_max = excluded.met_max;',
    ''
  );

  return lines.join('\n');
}

const outPath = path.resolve(process.cwd(), 'supabase/migrations/0008_library_seed_v2.sql');
const expected = buildSql();
const isCheck = process.argv.includes('--check');

if (isCheck) {
  if (!fs.existsSync(outPath)) {
    console.error(`Missing seed file: ${outPath}`);
    process.exit(1);
  }
  const actual = fs.readFileSync(outPath, 'utf8').replace(/\r\n/g, '\n');
  if (actual !== expected) {
    console.error('0008_library_seed_v2.sql is out of sync with src/domain/library.ts / sports.ts');
    process.exit(1);
  }
  console.log('Seed SQL is in sync.');
} else {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, expected, 'utf8');
  console.log(`Generated ${outPath}`);
}
