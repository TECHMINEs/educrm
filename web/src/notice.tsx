import { noticeOf, type About } from '../../core/notice.ts'

/** The same words on the student's page, in the settings and in the demo's little form. */
export function NoticeText({ about, lang }: { about: About; lang: 'en' | 'hi' }) {
  const n = noticeOf(lang, about)
  return (
    <section className="noticetext" translate="no" lang={lang}>
      <h2>{n.title}</h2>
      <dl>
        {n.points.map(([ask, answer]) => (
          <div key={ask}>
            <dt>{ask}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
      <p>{n.board}</p>
    </section>
  )
}
