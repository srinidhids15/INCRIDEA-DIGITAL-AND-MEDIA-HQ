-- Phase 3 defaults: event categories, coverage roles (with the skill used for recommendations) and
-- deliverable types per committee. All editable from Event settings; nothing here is hardcoded in the UI.

insert into public.event_categories (name, sort_order) values
  ('Cultural', 10), ('Technical', 20), ('Sports', 30), ('Workshop', 40), ('Competition', 50),
  ('Performance', 60), ('Inauguration', 70), ('Closing ceremony', 80), ('Informal', 90);

with r(committee, area, name, skill, sort_order) as (values
  ('media', 'Photography',     'Main photographer',            'Event photography',          10),
  ('media', 'Photography',     'Secondary photographer',       'Event photography',          20),
  ('media', 'Photography',     'Candid photographer',          'Candid photography',         30),
  ('media', 'Photography',     'Stage photographer',           'Stage photography',          40),
  ('media', 'Photography',     'Portrait photographer',        'Portrait photography',       50),
  ('media', 'Photography',     'Audience photographer',        'Event photography',          60),
  ('media', 'Photography',     'Sports/action photographer',   'Sports photography',         70),
  ('media', 'Videography',     'Main videographer',            'Event videography',         110),
  ('media', 'Videography',     'Secondary videographer',       'Event videography',         120),
  ('media', 'Videography',     'Cinematographer',              'Cinematography',            130),
  ('media', 'Videography',     'Camera operator',              'Camera operation',          140),
  ('media', 'Videography',     'Gimbal operator',              'Gimbal operation',          150),
  ('media', 'Videography',     'Behind-the-scenes videographer','Behind-the-scenes recording',160),
  ('media', 'Videography',     'Interview videographer',       'Interview recording',       170),
  ('media', 'Post-production', 'Photo selection',              'Photo editing',             210),
  ('media', 'Post-production', 'Photo editing',                'Photo editing',             220),
  ('media', 'Post-production', 'Lightroom editing',            'Lightroom editing',         230),
  ('media', 'Post-production', 'Photoshop retouching',         'Photoshop retouching',      240),
  ('media', 'Post-production', 'Video editing',                'Video editing',             250),
  ('media', 'Post-production', 'Colour grading',               'Colour grading',            260),
  ('media', 'Post-production', 'Highlight reel editing',       'Video editing',             270),
  ('media', 'Post-production', 'Aftermovie editing',           'Aftermovie editing',        280),
  ('smc', 'Social media', 'Live Instagram stories',      'Instagram story management', 10),
  ('smc', 'Social media', 'Reel concept creation',       'Reel concepts',              20),
  ('smc', 'Social media', 'Reel scripting',              'Script writing',             30),
  ('smc', 'Social media', 'Reel recording coordination', 'Reel concepts',              40),
  ('smc', 'Social media', 'Reel editing',                'Reel editing',               50),
  ('smc', 'Social media', 'Content planning',            'Content planning',           60),
  ('smc', 'Social media', 'Caption writing',             'Caption writing',            70),
  ('smc', 'Social media', 'Interview content',           'Interview recording',        80),
  ('smc', 'Social media', 'Trend-based content',         'Trend research',             90),
  ('smc', 'Social media', 'Instagram publishing',        'Content publishing',        100),
  ('smc', 'Social media', 'YouTube content',             'YouTube management',        110),
  ('smc', 'Social media', 'Behind-the-scenes updates',   'Behind-the-scenes recording',120),
  ('digital', 'Digital creatives', 'Event poster designer',        'Poster design',        10),
  ('digital', 'Digital creatives', 'Announcement creatives',       'Social media design',  20),
  ('digital', 'Digital creatives', 'Story designer',               'Social media design',  30),
  ('digital', 'Digital creatives', 'Participant info graphics',    'Layout design',        40),
  ('digital', 'Digital creatives', 'Schedule graphics',            'Layout design',        50),
  ('digital', 'Digital creatives', 'Result announcements',         'Social media design',  60),
  ('digital', 'Digital creatives', 'Winner announcement posters',  'Poster design',        70),
  ('digital', 'Digital creatives', 'Digital banners',              'Graphic design',       80),
  ('digital', 'Digital creatives', 'Event branding',               'Event identity design',90),
  ('digital', 'Digital creatives', 'On-the-spot creatives',        'Social media design', 100)
)
insert into public.coverage_roles (committee_id, area, name, skill_id, sort_order)
select c.id, r.area, r.name, s.id, r.sort_order
from r join public.committees c on c.slug = r.committee
left join public.skills s on s.name = r.skill;

with d(committee, name, sort_order) as (values
  ('media', 'Raw photographs', 10), ('media', 'Selected photographs', 20), ('media', 'Edited photographs', 30),
  ('media', 'Raw footage', 40), ('media', 'Edited footage', 50), ('media', 'Highlight reel', 60), ('media', 'Aftermovie', 70),
  ('smc', 'Promotional reel', 10), ('smc', 'Instagram stories', 20), ('smc', 'Published post', 30),
  ('smc', 'Event recap', 40), ('smc', 'YouTube upload', 50),
  ('digital', 'Event poster', 10), ('digital', 'Announcement creative', 20), ('digital', 'Story creative', 30),
  ('digital', 'Participant information graphic', 40), ('digital', 'Schedule graphic', 50),
  ('digital', 'Result announcement', 60), ('digital', 'Winner poster', 70), ('digital', 'Digital banner', 80)
)
insert into public.deliverable_types (committee_id, name, sort_order)
select c.id, d.name, d.sort_order from d join public.committees c on c.slug = d.committee;
