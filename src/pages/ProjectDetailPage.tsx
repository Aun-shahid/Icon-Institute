import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  projectFilters,
  projectRegions,
  sampleProjects,
  type SampleProject,
} from '../data/projects';
import { PlaceholderImage } from '../components/PlaceholderImage';
import { Seo } from '../components/Seo';
import { projectImage } from '../data/projectImages';
import { siteSeo } from '../data/seo';
import { getPublished } from '../hooks/usePublished';
import { assetUrl } from '../lib/api';
import { regionsOf } from '../lib/projectSearch.mjs';
import {
  BankIcon,
  BriefcaseIcon,
  CalendarIcon,
  CoinsIcon,
  DownloadIcon,
  MapPinIcon,
  UsersIcon,
} from '../components/Icons';

const expertiseLabels: Record<string, string> = Object.fromEntries(
  projectFilters.expertise.map((e) => [e.value, e.label])
);
const volumeLabels: Record<string, string> = Object.fromEntries(
  projectFilters.volumes.map((v) => [v.value, v.label])
);

/** `2025-12-01` → `01/12/2025`, the format the reference pages use. */
function formatDay(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

function periodText(project: SampleProject): string {
  if (project.periodLabel) return project.periodLabel;
  if (project.periodStart || project.periodEnd) {
    return [formatDay(project.periodStart), formatDay(project.periodEnd)]
      .filter(Boolean)
      .join(' - ');
  }
  // A project may have no years at all: the line is then empty and not shown.
  return [project.yearStart, project.yearEnd].filter((y) => y != null).join(' – ');
}

/** One icon-labelled fact, as on the original project pages. */
function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarIcon;
  label: string;
  value?: string;
}) {
  if (!value) return null;
  return (
    <div className="project-fact">
      <span className="project-fact__icon" aria-hidden="true">
        <Icon />
      </span>
      <div className="project-fact__body">
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    </div>
  );
}

export function ProjectDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();

  // Bundled data covers the first paint and the CMS-offline case; the
  // published record replaces it as soon as it arrives.
  const [project, setProject] = useState<SampleProject | undefined>(() =>
    sampleProjects.find((p) => (p.slug ?? p.id) === slug)
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    getPublished<SampleProject>(`/projects/${slug}`)
      .then((live) => {
        if (cancelled) return;
        if (live) setProject(live);
        // An earlier address of a project still opens it; show its present
        // address in the browser, so that is the one visitors share.
        if (live?.slug && slug && live.slug !== slug) {
          navigate(`/projects/detail/${live.slug}`, { replace: true });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, navigate]);

  if (!project) {
    return (
      <div className="content-section container">
        <h1>{loading ? 'Loading project…' : 'Project not found'}</h1>
        {!loading && (
          <p className="back-link">
            <Link to="/projects">← All projects</Link>
          </p>
        )}
      </div>
    );
  }

  const projectRegionSlugs = regionsOf(project);
  const regions = projectRegions.filter((r) => projectRegionSlugs.includes(r.slug));
  const expertiseLabel = project.expertise
    ? (expertiseLabels[project.expertise] ?? project.expertise)
    : undefined;
  const volumeText =
    project.volumeAmount ??
    (project.volume ? (volumeLabels[project.volume] ?? project.volume) : undefined);
  const body = project.body?.filter((p) => p.trim()) ?? [];
  // A project may have neither a description nor a summary: nothing is shown then.
  const summary = project.description?.trim() ?? '';
  const paragraphs = body.length > 0 ? body : summary ? [summary] : [];
  const period = periodText(project);
  // For search engines only: the subtitle, else the summary, else the title.
  const seoDescription = project.subtitle?.trim() || summary || project.title;
  const countries = project.countries?.length
    ? project.countries.join(', ')
    : project.country;
  const hasFacts = Boolean(
    period || countries || expertiseLabel || volumeText || project.financing || project.clientName
  );

  return (
    <div className="project-detail">
      <Seo
        title={`${project.title} | Projects | ICON-INSTITUTE`}
        description={seoDescription}
        path={`/projects/detail/${project.slug ?? project.id}`}
        type="article"
        image={project.image ?? siteSeo.defaultImage}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Project',
          name: project.title,
          description: project.subtitle?.trim() || summary || undefined,
          // A project may name no country; the property is then left out.
          areaServed: countries || undefined,
          startDate:
            project.periodStart ??
            (project.yearStart != null ? String(project.yearStart) : undefined),
          endDate:
            project.periodEnd ?? (project.yearEnd != null ? String(project.yearEnd) : undefined),
          funder: project.financing
            ? { '@type': 'Organization', name: project.financing }
            : undefined,
          provider: { '@type': 'Organization', name: siteSeo.siteName },
        }}
      />

      <section className="content-section">
        <div className="container">
          <p className="back-link">
            <Link to="/projects">← All projects</Link>
            {regions.map((region) => (
              <span key={region.slug}>
                {' · '}
                <Link to={region.href}>Projects {region.title}</Link>
              </span>
            ))}
          </p>

          <div className="project-detail__grid">
            <article className="project-detail__main">
              <header className="project-detail__header">
                <h1>{project.title}</h1>
                {project.subtitle && (
                  <p className="project-detail__subtitle">{project.subtitle}</p>
                )}
              </header>

              {/* Own image, else the expertise's standard photo (same rule as the cards). */}
              <PlaceholderImage
                src={projectImage(project)}
                alt={project.title}
                className="project-detail__img"
                aspectRatio="16 / 9"
              />

              {paragraphs.length > 0 && (
                <>
                  <h3 className="project-detail__section-title">Project description</h3>
                  {paragraphs.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </>
              )}

              {project.pdf && (
                <p className="project-detail__download">
                  <a
                    className="btn btn--primary"
                    href={assetUrl(project.pdf)}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                  >
                    <DownloadIcon className="btn__icon" aria-hidden="true" />
                    Download PDF
                  </a>
                </p>
              )}
            </article>

            {/* A project with no fact at all gets no empty box. */}
            {hasFacts && (
            <aside className="project-detail__facts" aria-label="Project facts">
              <dl className="project-facts">
                <Fact icon={CalendarIcon} label="Period" value={period} />
                <Fact icon={MapPinIcon} label="Country" value={countries} />
                <Fact icon={BriefcaseIcon} label="Expertise" value={expertiseLabel} />
                <Fact
                  icon={CoinsIcon}
                  label="Volume"
                  value={volumeText}
                />
                <Fact icon={BankIcon} label="Financing" value={project.financing} />
                <Fact icon={UsersIcon} label="Client name" value={project.clientName} />
              </dl>
            </aside>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
