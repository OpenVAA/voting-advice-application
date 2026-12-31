-- Speed test only: seven copies of every candidate standing in the largest constituency. Undo: delete from candidates where external_id like 'spk_%';
with big as (select constituency_id from nominations where candidate_id is not null group by 1 order by count(*) desc limit 1),
src as (select n.id nid, c.*, k, gen_random_uuid() new_id from nominations n join candidates c on c.id = n.candidate_id cross join generate_series(1, 7) k where n.constituency_id = (select constituency_id from big)),
ins as (insert into candidates (id, project_id, first_name, last_name, answers, confirmed, external_id)
  select new_id, project_id, first_name, last_name || ' ' || k, (select jsonb_object_agg(e.key, (select o.answers -> e.key from src o where o.k = src.k order by md5(o.id::text || src.new_id::text) limit 1)) from jsonb_each(src.answers) e), confirmed, 'spk_' || new_id from src returning id)
insert into nominations (project_id, candidate_id, election_id, constituency_id, election_round, parent_nomination_id, confirmed, external_id)
  select n.project_id, src.new_id, n.election_id, n.constituency_id, n.election_round, n.parent_nomination_id, n.confirmed, 'spk_' || src.new_id from src join nominations n on n.id = src.nid;
