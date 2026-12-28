-- Tags put on with the button. Until now the button wrote them into the text, as the last line.
alter table entry add column tags text[] not null default '{}';
alter table memo add column tags text[] not null default '{}';

create function pg_temp.tag_line(t text) returns text language sql as $$
  select case when line !~* '#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})( |$)'
    -- Not inside a code block that was left open.
    and (length(t) - length(replace(t, '```', ''))) / 3 % 2 = 0 then line end
  from (select substring(t from '(?:^|\n\n)(#[^\s#0-9.,;:!?()/«»"''`*\[\]-][^\s#.,;:!?()/«»"''`*\[\]]*(?: #[^\s#0-9.,;:!?()/«»"''`*\[\]-][^\s#.,;:!?()/«»"''`*\[\]]*)*)$') as line) s
$$;
create function pg_temp.words(line text) returns text[] language sql as $$
  select array(select lower(substr(w, 2)) from unnest(string_to_array(line, ' ')) w)
$$;
update entry set tags = pg_temp.words(pg_temp.tag_line(text)), text = rtrim(left(text, length(text) - length(pg_temp.tag_line(text))), E' \n')
  where pg_temp.tag_line(text) is not null;
-- A note cannot be left without text.
update memo set tags = pg_temp.words(pg_temp.tag_line(text)), text = rtrim(left(text, length(text) - length(pg_temp.tag_line(text))), E' \n')
  where pg_temp.tag_line(text) is not null and pg_temp.tag_line(text) <> text;
