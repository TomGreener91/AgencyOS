// Reads quote versions and quote templates as the app's own records. The row mapping is shared with
// the project loader in crm.ts, which reads only the approved versions.
import { sql, type SQL } from 'drizzle-orm';
import type { Quote, QuoteTemplate } from '@/types';
import type { Db } from '../client';
import { QUOTE_COLUMNS, quoteOf, rowsOf, type QuoteRow } from './crm';

/** Every quote version of one project, or of all projects when `projectId` is undefined. */
export const quotesQuery = (projectId?: string): SQL => sql`
  select ${QUOTE_COLUMNS}
  from quote_group g
  join quote_version v on v.group_id = g.id
  where ${projectId === undefined ? sql`true` : sql`g.project_id = ${projectId}`}
  order by g.project_id collate "C", v.group_id collate "C", v.version`;

/** One quote version by its id. */
export const quoteByIdQuery = (id: string): SQL => sql`
  select ${QUOTE_COLUMNS}
  from quote_version v
  join quote_group g on g.id = v.group_id
  where v.id = ${id}`;

/** Lists the quote versions of one project, or of every project when none is named. */
export async function loadQuotes(db: Db, projectId?: string): Promise<Quote[]> {
  return (await rowsOf<QuoteRow>(db, quotesQuery(projectId))).map(quoteOf);
}

/** Reads one quote version; undefined when it does not exist. */
export async function loadQuote(db: Db, id: string): Promise<Quote | undefined> {
  const [row] = await rowsOf<QuoteRow>(db, quoteByIdQuery(id));
  return row && quoteOf(row);
}

type TemplateRow = {
  id: string;
  name: string;
  description: string;
  default_contingency_percent: number;
  content: Pick<QuoteTemplate, 'sections' | 'items' | 'percentageItems' | 'expenses'>;
};

/** Lists the reusable quote templates in id order. */
export async function loadQuoteTemplates(db: Db): Promise<QuoteTemplate[]> {
  const rows = await rowsOf<TemplateRow>(
    db,
    sql`select id, name, description, default_contingency_percent::float8 as default_contingency_percent, content
      from quote_template order by id collate "C"`,
  );
  return rows.map((r) => ({
    ...r.content,
    id: r.id,
    name: r.name,
    description: r.description,
    defaultContingencyPercent: r.default_contingency_percent,
  }));
}
