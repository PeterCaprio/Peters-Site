export interface Project {
  title: string;
  /** "owner/name" on GitHub */
  repo: string;
  /** e.g. 'GIS', 'Environmental', 'Data Science', 'Trip Reports' */
  group: string;
  description: string;
  /** optional picture, as a file name inside public/ */
  image?: string;
}

// Add your projects here. Groups appear in the order they are first used.
export const projects: Project[] = [
  // { title: 'Sequoia grove map', repo: 'PeterCaprio/your-repo', group: 'GIS', description: 'What it is and why.' },
];

export function groupProjects(list: Project[]) {
  const groups = new Map<string, Project[]>();
  for (const project of list) groups.set(project.group, [...(groups.get(project.group) ?? []), project]);
  return [...groups].map(([group, projects]) => ({ group, projects }));
}
