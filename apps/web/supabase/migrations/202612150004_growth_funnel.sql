-- Retain legacy rows without inventing an entry point or chronology for them.
-- The existing session/page_view and flow/event unique indexes stay in force.
alter table public.growth_events
  add column entry_point text,
  add column flow_step smallint,
  drop constraint growth_events_event_type_check,
  add constraint growth_events_event_type_check check (
    event_type in (
      'page_view', 'quick_draw_flipped', 'quick_analysis_viewed',
      'reading_started', 'reading_failed', 'reading_quota_limited',
      'reading_safety_intercepted', 'reading_completed', 'reading_result_viewed',
      'feedback_submitted', 'share_image_generated', 'share_downloaded', 'share_completed'
    )
  ),
  add constraint growth_events_flow_check check (
    (event_type = 'page_view' and flow_id is null and entry_point is null and flow_step is null)
    or (event_type <> 'page_view' and flow_id is not null
        and entry_point is not null and entry_point in ('home', 'new', 'ritual')
        and flow_step is not null and flow_step between 1 and 13
        and (entry_point <> 'ritual' or event_type not in ('quick_draw_flipped', 'quick_analysis_viewed')))
  ) not valid,
  add constraint growth_events_reading_check check (
    (reading_id is not null) = (event_type in (
      'reading_completed', 'reading_result_viewed', 'feedback_submitted',
      'share_image_generated', 'share_downloaded', 'share_completed'
    ))
  ) not valid;
