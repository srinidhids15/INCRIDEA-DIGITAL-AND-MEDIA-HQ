-- Phase 1: starting skills & software taxonomy (reference data, needed in every environment).
-- Heads and super admins can rename, regroup, deactivate and extend all of this from the app.
-- Skills are phrased as abilities ("Script writing"), not job titles, so one person can hold many.

-- The three founding committees are reference data too (they were only in seed.sql before).
insert into public.committees (slug, name, short_name, color) values
  ('smc',     'Social Media Committee', 'SMC',     '#C2577A'),
  ('media',   'Media Committee',        'Media',   '#B7791F'),
  ('digital', 'Digital Committee',      'Digital', '#3B6FB6')
on conflict (slug) do nothing;

with cat(kind, name, sort_order) as (values
  ('skill',    'Content creation',          10),
  ('skill',    'Mobile editing',            20),
  ('skill',    'Social media operations',   30),
  ('skill',    'Photography',               40),
  ('skill',    'Videography',               50),
  ('skill',    'Photo post-production',     60),
  ('skill',    'Video post-production',     70),
  ('skill',    'Graphic design',            80),
  ('skill',    'Design & UX',               90),
  ('software', 'Mobile editing apps',       10),
  ('software', 'Video & audio',             20),
  ('software', 'Photo',                     30),
  ('software', 'Design',                    40)
)
insert into public.skill_categories (kind, name, sort_order)
select kind::public.skill_kind, name, sort_order from cat;

with s(category, name, committees, aliases) as (values
  -- Social Media: content creation
  ('Content creation', 'Content strategy',        '{smc}', '{strategist,strategy}'),
  ('Content creation', 'Content planning',        '{smc}', '{planner,planning,content calendar}'),
  ('Content creation', 'Reel concepts',           '{smc}', '{reel ideas,reel concept}'),
  ('Content creation', 'Script writing',          '{smc}', '{scripting,scriptwriter,script writer}'),
  ('Content creation', 'Caption writing',         '{smc}', '{captions,caption writer}'),
  ('Content creation', 'Copywriting',             '{smc,digital}', '{copywriter,copy}'),
  ('Content creation', 'Trend research',          '{smc}', '{trends}'),
  ('Content creation', 'Story creation',          '{smc}', '{stories}'),
  ('Content creation', 'Hook writing',            '{smc}', '{hooks}'),
  -- Social Media: mobile editing
  ('Mobile editing', 'Mobile video editing',      '{smc}', '{mobile editing,phone editing}'),
  ('Mobile editing', 'Reel editing',              '{smc}', '{reels,reel editor}'),
  ('Mobile editing', 'Transition editing',        '{smc}', '{transitions}'),
  ('Mobile editing', 'Effects editing',           '{smc}', '{effects,vfx}'),
  ('Mobile editing', 'Short-form content editing','{smc}', '{short form,shorts}'),
  -- Social Media: operations
  ('Social media operations', 'Instagram management',       '{smc}', '{instagram,ig}'),
  ('Social media operations', 'YouTube management',         '{smc}', '{youtube,yt}'),
  ('Social media operations', 'Content publishing',         '{smc}', '{publishing,posting}'),
  ('Social media operations', 'Content scheduling',         '{smc}', '{scheduling}'),
  ('Social media operations', 'Community management',       '{smc}', '{community}'),
  ('Social media operations', 'Engagement management',      '{smc}', '{engagement}'),
  ('Social media operations', 'Social media analytics',     '{smc}', '{analytics,insights}'),
  ('Social media operations', 'Instagram story management', '{smc}', '{ig stories,instagram stories}'),
  -- Media: photography
  ('Photography', 'Event photography',     '{media}', '{photographer,event photographer}'),
  ('Photography', 'Candid photography',    '{media}', '{candids}'),
  ('Photography', 'Portrait photography',  '{media}', '{portraits}'),
  ('Photography', 'Stage photography',     '{media}', '{concert photography}'),
  ('Photography', 'Sports photography',    '{media}', '{sports}'),
  ('Photography', 'Product photography',   '{media}', '{product shots}'),
  ('Photography', 'DSLR photography',      '{media}', '{dslr}'),
  ('Photography', 'Mirrorless photography','{media}', '{mirrorless}'),
  -- Media: videography
  ('Videography', 'Event videography',           '{media}', '{videographer,event videographer}'),
  ('Videography', 'Cinematography',              '{media}', '{cinematographer,dop}'),
  ('Videography', 'Camera operation',            '{media}', '{camera operator}'),
  ('Videography', 'Gimbal operation',            '{media}', '{gimbal}'),
  ('Videography', 'Interview recording',         '{media}', '{interviews}'),
  ('Videography', 'Behind-the-scenes recording', '{media,smc}', '{bts,behind the scenes}'),
  ('Videography', 'Drone operation',             '{media}', '{drone,drone pilot,aerial}'),
  -- Media: photo post-production
  ('Photo post-production', 'Photo editing',         '{media}', '{photo editor}'),
  ('Photo post-production', 'Lightroom editing',     '{media}', '{lr editing}'),
  ('Photo post-production', 'Photoshop retouching',  '{media,digital}', '{retouching,retoucher}'),
  ('Photo post-production', 'Colour correction',     '{media}', '{color correction}'),
  ('Photo post-production', 'Photo manipulation',    '{media,digital}', '{manipulation,compositing}'),
  -- Media: video post-production
  ('Video post-production', 'Video editing',      '{media,smc}', '{video editor}'),
  ('Video post-production', 'Cinematic editing',  '{media}', '{cinematic}'),
  ('Video post-production', 'Aftermovie editing', '{media}', '{aftermovie}'),
  ('Video post-production', 'Colour grading',     '{media}', '{color grading,grading,colorist}'),
  ('Video post-production', 'Audio editing',      '{media,smc}', '{audio}'),
  ('Video post-production', 'Sound design',       '{media}', '{sfx}'),
  ('Video post-production', 'Motion graphics',    '{media,digital,smc}', '{motion design,mograph,motion}'),
  -- Digital: graphic design
  ('Graphic design', 'Poster design',          '{digital}', '{posters}'),
  ('Graphic design', 'Graphic design',         '{digital}', '{graphic designer,designer}'),
  ('Graphic design', 'Social media design',    '{digital,smc}', '{social creatives,creatives}'),
  ('Graphic design', 'Typography',             '{digital}', '{type,lettering}'),
  ('Graphic design', 'Layout design',          '{digital}', '{layouts}'),
  ('Graphic design', 'Branding',               '{digital}', '{brand design}'),
  ('Graphic design', 'Illustration',           '{digital}', '{illustrator artist}'),
  ('Graphic design', 'Digital artwork',        '{digital}', '{digital art}'),
  ('Graphic design', 'Event identity design',  '{digital}', '{event identity}'),
  -- Digital: design & UX
  ('Design & UX', 'UI/UX design',            '{digital}', '{ui,ux,ui ux,product design}'),
  ('Design & UX', 'Wireframing',             '{digital}', '{wireframes}'),
  ('Design & UX', 'Prototyping',             '{digital}', '{prototypes}'),
  ('Design & UX', 'Presentation design',     '{digital}', '{presentations,slides,decks}'),
  ('Design & UX', 'Creative direction',      '{digital,smc,media}', '{creative director,art direction}'),
  ('Design & UX', 'Visual identity design',  '{digital}', '{visual identity}'),
  ('Design & UX', 'Template creation',       '{digital}', '{templates}'),
  -- Software
  ('Mobile editing apps', 'CapCut',         '{smc}', '{capcut}'),
  ('Mobile editing apps', 'VN',             '{smc}', '{vn editor}'),
  ('Mobile editing apps', 'Alight Motion',  '{smc}', '{alight}'),
  ('Mobile editing apps', 'InShot',         '{smc}', '{inshot}'),
  ('Video & audio', 'Adobe Premiere Pro',   '{smc,media}', '{premiere,premiere pro,pr}'),
  ('Video & audio', 'Adobe After Effects',  '{smc,media,digital}', '{after effects,ae}'),
  ('Video & audio', 'DaVinci Resolve',      '{smc,media}', '{davinci,resolve}'),
  ('Video & audio', 'Final Cut Pro',        '{smc,media}', '{final cut,fcp,fcpx}'),
  ('Video & audio', 'Adobe Audition',       '{smc,media}', '{audition}'),
  ('Photo', 'Adobe Lightroom',              '{media}', '{lightroom,lr}'),
  ('Photo', 'Adobe Photoshop',              '{media,digital}', '{photoshop,ps}'),
  ('Design', 'Canva',                       '{digital,smc}', '{canva}'),
  ('Design', 'Adobe Illustrator',           '{digital}', '{illustrator,ai}'),
  ('Design', 'Adobe InDesign',              '{digital}', '{indesign}'),
  ('Design', 'Figma',                       '{digital}', '{figma}')
),
ins as (
  insert into public.skills (category_id, name, aliases)
  select c.id, s.name, s.aliases::text[] from s join public.skill_categories c on c.name = s.category
  returning id, name
)
insert into public.skill_committees (skill_id, committee_id)
select ins.id, cm.id
from ins
join s on s.name = ins.name
join public.committees cm on cm.slug = any (s.committees::text[]);
