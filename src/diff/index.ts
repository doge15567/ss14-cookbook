import { readFileSync } from 'fs';
import { Path, glob } from 'glob';
import prompts, { Choice } from 'prompts';
import { GameData } from '../types';
import { calculateDiff } from './diff';
import { DataFileInfo, ObjectDiff, RecipeListDiff } from './types';

const GameDataPattern = 'public/data/data_*.*.json';

const FileNamePartsPattern = /^data_([^.]+)\.([0-9a-f]+)\.json$/;

const NeutralCollator = new Intl.Collator('en-US');

function formatFileDate(date: Date): string {
  const year = date.getFullYear().toString().padStart(4, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
};

function formatDataFile(path: Path): DataFileInfo {
  const [, fork, hash] = FileNamePartsPattern.exec(path.name)!;
  return {
    fork,
    hash,
    fullPath: path.fullpath(),
    date: path.birthtime ? formatFileDate(path.birthtime) : '????-??-??',
  };
}

function formatFileChoice(info: DataFileInfo): Choice {
  return {
    title: `${info.fork} - ${info.date}`,
    description: info.hash,
    value: info,
  };
}

function formatObjectDiff(diff: ObjectDiff, indent = ''): string {
  const fields = [...diff.added, ...diff.removed, ...diff.changed];
  fields.sort(
    diff.isArray
      ? (a, b) => (+a.key) - (+b.key)
      : (a, b) => NeutralCollator.compare(a.key, b.key)
  );

  let result = '';
  for (const field of fields) {
    const key = diff.isArray
      ? `/* ${field.key} */`
      : `${field.key}:`;
    if (field.sub) {
      result += ` ${indent}${key} ${field.sub.isArray ? '[' : '{'}\n`;
      result += formatObjectDiff(field.sub, `${indent}  `);
      result += `\n ${indent}${field.sub.isArray ? ']' : '}'}\n`
    } else {
      if ('prev' in field) {
        result += removed(`-${indent}${key} ${JSON.stringify(field.prev)}`);
        result += '\n';
      }
      if ('next' in field) {
        result += added(`+${indent}${key} ${JSON.stringify(field.next)}`);
        result += '\n';
      }
    }
  }

  return result.trimEnd();
}

function printRecipeDiff(diff: RecipeListDiff): void {
  if (diff.removed.length > 0) {
    console.log(`Removed recipes (${diff.removed.length}):`);
    console.log('* ' + diff.removed.join('\n* '));
  }

  if (diff.added.length > 0) {
    console.log(`New recipes (${diff.added.length}):`);
    console.log('* ' + diff.added.join('\n* '));
  }

  if (diff.changed.length > 0) {
    console.log(`Changed recipes (${diff.changed.length}):`);

    for (const recipe of diff.changed) {
      console.log(`* ${recipe.id}:`);
      const formatted = formatObjectDiff(recipe);
      console.log('   ' + formatted.replaceAll('\n', '\n   '));
    }
  }
}

function removed(content: string): string {
  return `\x1b[91m${content}\x1b[0m`;
}

function added(content: string): string {
  return `\x1b[92m${content}\x1b[0m`;
}

async function main() {
  const paths = await glob(GameDataPattern, {
    stat: true, // We need file times
    withFileTypes: true,
  });
  const dataFiles = paths.map(formatDataFile);
  dataFiles.sort((a, b) =>
    NeutralCollator.compare(a.fork, b.fork) ||
    NeutralCollator.compare(b.date, a.date) ||
    NeutralCollator.compare(a.hash, b.hash)
  );

  const firstFile = await prompts({
    name: 'first',
    message: 'First file',
    type: 'select',
    initial: 0,
    choices: dataFiles.map(formatFileChoice),
  });
  const first = firstFile.first as DataFileInfo;
  if (!first) {
    return;
  }

  const dataFilesRoundTwo = dataFiles.filter(f => f !== first);
  const secondFile = await prompts({
    name: 'second',
    message: 'Second file',
    type: 'select',
    initial: dataFilesRoundTwo.findIndex(f => f.fork === first.fork),
    choices: dataFilesRoundTwo.map(formatFileChoice),
  });
  const second = secondFile.second as DataFileInfo;
  if (!second) {
    return;
  }

  const firstData = JSON.parse(
    readFileSync(first.fullPath, {encoding: 'utf8'})
  ) as GameData;
  const secondData = JSON.parse(
    readFileSync(second.fullPath, {encoding: 'utf8'})
  ) as GameData;

  const diff = calculateDiff(secondData, firstData);
  printRecipeDiff(diff.recipes);
};
main().catch(e => {
  console.error(e);
  process.exit(-1);
});
