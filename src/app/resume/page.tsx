import QRCode from "qrcode";
import Image from "next/image";
import Link from "next/link";
import { publicSiteUrl } from "@/content/profile";
import { readPublication } from "@/db/store";

export const dynamic = "force-dynamic";

export default async function ResumePage() {
  const siteUrl = publicSiteUrl();
  const qr = siteUrl
    ? await QRCode.toDataURL(siteUrl, { margin: 1, width: 150, color: { dark: "#1f3b5c", light: "#ffffff" } })
    : null;
  const { profile, resume, version } = readPublication();
  return (
    <main
      data-version={version}
      className="resume-page mx-auto max-w-[8.5in] bg-white px-6 py-8 text-[#252525] shadow-sm print:max-w-none print:p-0"
    >
      <header className="resume-header">
        <div>
          <h1>个人简历</h1>
          <h2>
            {profile.nameZh} <span>{profile.nameEn}</span>
          </h2>
          {resume.researchDirection ? <p>{resume.researchDirection}</p> : null}
        </div>
        <div className="resume-qr">
          {qr ? (
            <a href={siteUrl}>
              <Image src={qr} alt="扫码打开个人网站" width={78} height={78} unoptimized />
            </a>
          ) : null}
          <small>{siteUrl ? "扫码进入个人网站" : ""}</small>
        </div>
      </header>
      {resume.intention.length > 0 && (
        <ResumeSection title="求职意向">
          <p className="resume-lead">{resume.intention}</p>
        </ResumeSection>
      )}
      {resume.overview.length > 0 && (
        <ResumeSection title="个人概述">
          <p>{resume.overview}</p>
        </ResumeSection>
      )}
      {resume.education.length > 0 && (
        <ResumeSection title="教育背景">
          <div className="resume-rows">
            {resume.education.map(([name, degree, date]) => (
              <ResumeRow key={name} title={`${name} ｜ ${degree}`} date={date} />
            ))}
          </div>
          {resume.researchDirection && <p className="resume-indent">研究方向：{resume.researchDirection}</p>}
        </ResumeSection>
      )}
      <ResumeSection title="项目经历">
        {!resume.projects.length && (
          <p>
            当前尚未选入公开简历项目。
            <Link className="underline" href="/projects">
              浏览项目
            </Link>
          </p>
        )}
        {resume.projects.map((project, i) => (
          <article key={project.id ?? i} className="resume-project">
            <ResumeRow title={project.title + (project.meta ? "｜" + project.meta : "")} date={project.date} />
            {project.body.map((line, index) => (
              <p className="resume-indent" key={index}>
                {line}
              </p>
            ))}
            {project.url && (
              <Link className="underline" href={project.url}>
                交互项目页
              </Link>
            )}
            {project.primaryUrl && (
              <a className="ml-3 underline" href={project.primaryUrl}>
                项目资料
              </a>
            )}
          </article>
        ))}
      </ResumeSection>
      {resume.skills.length > 0 && (
        <ResumeSection title="专业技能">
          <ul className="resume-list">
            {resume.skills.map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
        </ResumeSection>
      )}
      {resume.papers.length > 0 && (
        <ResumeSection title="论文与研究成果">
          <ol className="resume-list resume-papers">
            {resume.papers.map((paper) => (
              <li key={paper}>{paper}</li>
            ))}
          </ol>
        </ResumeSection>
      )}
      <footer className="resume-footer">
        <Link href="/">Hublink 个人工作图谱</Link>
        <span>{version}</span>
      </footer>
    </main>
  );
}

function ResumeSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="resume-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
function ResumeRow({ title, date }: { title: string; date?: string }) {
  return (
    <div className="resume-row">
      <strong>{title}</strong>
      {date ? <span>{date}</span> : null}
    </div>
  );
}
