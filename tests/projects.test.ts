import { expect, test } from 'vitest';
import { groupProjects } from '../src/data/projects';

const p = (title: string, group: string) => ({ title, group, repo: 'x/y', description: '' });

test('groups keep the order they first appear in', () => {
  const out = groupProjects([p('a', 'GIS'), p('b', 'Data Science'), p('c', 'GIS')]);
  expect(out.map((g) => [g.group, g.projects.map((x) => x.title)])).toEqual([['GIS', ['a', 'c']], ['Data Science', ['b']]]);
});
test('no projects means no groups', () => expect(groupProjects([])).toEqual([]));
