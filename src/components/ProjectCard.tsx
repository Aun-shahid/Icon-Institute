import { Link } from 'react-router-dom';
import { projectImage } from '../data/projectImages';
import { projectFilters, type SampleProject } from '../data/projects';
import { PlaceholderImage } from './PlaceholderImage';
import { getExpertiseIcon } from './iconMap';

const volumeLabels: Record<string, string> = Object.fromEntries(
  projectFilters.volumes.map((v) => [v.value, v.label])
);

function formatDay(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** The period line as the reference listing shows it. */
export function projectPeriod(project: SampleProject): string {
  if (project.periodLabel) return project.periodLabel;
  if (project.periodStart || project.periodEnd) {
    return [formatDay(project.periodStart), formatDay(project.periodEnd)]
      .filter(Boolean)
      .join(' - ');
  }
  // A project may have no years at all: the line is then empty and not shown.
  return [project.yearStart, project.yearEnd].filter((y) => y != null).join(' – ');
}

/**
 * A project in a listing: expertise mark, image, title, countries and running
 * period — the fields the reference project grid shows — linking to the
 * project's own page.
 */
export function ProjectCard({ project }: { project: SampleProject }) {
  const href = `/projects/detail/${project.slug ?? project.id}`;
  const { Icon, accent } = getExpertiseIcon(project.expertise ?? '');
  const period = projectPeriod(project);
  const volume =
    project.volumeAmount ??
    (project.volume ? (volumeLabels[project.volume] ?? project.volume) : '');
  const countries = project.countries?.length
    ? project.countries.join(', ')
    : project.country;

  return (
    <article className="project-card">
      <Link to={href} className="project-card__link">
        <span className="project-card__media">
          <PlaceholderImage
            src={projectImage(project)}
            alt=""
            className="project-card__img"
            aspectRatio="4 / 3"
          />
          <span
            className={`icon-tile icon-tile--${accent} project-card__icon`}
            aria-hidden="true"
          >
            <Icon />
          </span>
        </span>

        <span className="project-card__body">
          <h3 className="project-card__title">{project.title}</h3>
          {/* A project may name no country: no empty line is shown for it. */}
          {countries && <span className="project-card__meta">{countries}</span>}
          {period && <span className="project-card__meta">{period}</span>}
          {volume && (
            <span className="project-card__meta project-card__meta--volume">{volume}</span>
          )}
        </span>
      </Link>
    </article>
  );
}
