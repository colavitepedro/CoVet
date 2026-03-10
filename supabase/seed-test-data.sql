begin;

-- Seed de homologacao para popular uma clinica ja existente com massa de testes.
-- Se quiser forcar uma clinica especifica, troque o valor de v_target_clinic_id.

do $$
declare
  v_target_clinic_id uuid := null;
  v_clinic_id uuid;
  v_actor_id uuid;
begin
  select c.id
  into v_clinic_id
  from public.clinics c
  where c.is_active
    and (v_target_clinic_id is null or c.id = v_target_clinic_id)
  order by
    case when c.id = v_target_clinic_id then 0 else 1 end,
    c.created_at desc
  limit 1;

  if v_clinic_id is null then
    raise exception 'Nenhuma clinica ativa encontrada para a seed.';
  end if;

  select coalesce(
    (
      select cm.user_id
      from public.clinic_memberships cm
      where cm.clinic_id = v_clinic_id
        and cm.status = 'active'
      order by cm.created_at asc
      limit 1
    ),
    (
      select c.created_by
      from public.clinics c
      where c.id = v_clinic_id
    )
  )
  into v_actor_id;

  if v_actor_id is null then
    raise exception 'Nao foi possivel resolver um usuario autor para a clinica %.', v_clinic_id;
  end if;

  insert into public.catalog_items (
    clinic_id,
    kind,
    grooming_service_kind,
    sku,
    name,
    description,
    cost_price,
    markup_percent,
    sale_price,
    track_stock,
    unit,
    created_by
  )
  select
    v_clinic_id,
    src.kind::public.catalog_item_kind,
    case
      when src.grooming_service_kind is null then null
      else src.grooming_service_kind::public.grooming_catalog_kind
    end,
    src.sku,
    src.name,
    src.description,
    src.cost_price,
    src.markup_percent,
    src.sale_price,
    src.track_stock,
    src.unit,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"sku":"QA-P-001","kind":"product","name":"Antipulgas NexPet 20-40kg","description":"Tratamento mensal para controle de pulgas e carrapatos.","cost_price":52.40,"markup_percent":56,"sale_price":81.90,"track_stock":true,"unit":"caixa"},
      {"sku":"QA-P-002","kind":"product","name":"Vermifugo Spectrum Vet","description":"Comprimido de amplo espectro para protocolos rotineiros.","cost_price":18.90,"markup_percent":58,"sale_price":29.90,"track_stock":true,"unit":"caixa"},
      {"sku":"QA-P-003","kind":"product","name":"Shampoo Dermacalm","description":"Shampoo dermatologico para pele sensivel.","cost_price":24.80,"markup_percent":61,"sale_price":39.90,"track_stock":true,"unit":"frasco"},
      {"sku":"QA-P-004","kind":"product","name":"Otosan Gotas","description":"Solucao otologica para manutencao e tratamento inicial.","cost_price":16.70,"markup_percent":68,"sale_price":28.10,"track_stock":true,"unit":"frasco"},
      {"sku":"QA-P-005","kind":"product","name":"Suplemento Articular 60 caps","description":"Suporte articular para pacientes senior.","cost_price":58.20,"markup_percent":52,"sale_price":88.50,"track_stock":true,"unit":"pote"},
      {"sku":"QA-P-006","kind":"product","name":"Sache Urinary Care","description":"Alimento umido de apoio para pacientes urinarios.","cost_price":6.20,"markup_percent":77,"sale_price":10.95,"track_stock":true,"unit":"un"},
      {"sku":"QA-P-007","kind":"product","name":"Colar Elizabetano 15 cm","description":"Apoio no pos-operatorio e em tratamentos dermatologicos.","cost_price":11.30,"markup_percent":73,"sale_price":19.50,"track_stock":true,"unit":"un"},
      {"sku":"QA-P-008","kind":"product","name":"Curativo Spray SilverVet","description":"Spray cicatrizante para uso ambulatorial.","cost_price":22.10,"markup_percent":64,"sale_price":36.20,"track_stock":true,"unit":"un"},
      {"sku":"QA-S-001","kind":"service","grooming_service_kind":null,"name":"Consulta clinica","description":"Consulta veterinaria completa com avaliacao geral.","cost_price":0,"markup_percent":0,"sale_price":140.00,"track_stock":false,"unit":"servico"},
      {"sku":"QA-S-002","kind":"service","grooming_service_kind":null,"name":"Retorno clinico","description":"Revisao de caso e ajuste de conduta.","cost_price":0,"markup_percent":0,"sale_price":90.00,"track_stock":false,"unit":"servico"},
      {"sku":"QA-S-003","kind":"service","grooming_service_kind":null,"name":"Hemograma completo","description":"Coleta e analise laboratorial basica.","cost_price":0,"markup_percent":0,"sale_price":75.00,"track_stock":false,"unit":"servico"},
      {"sku":"QA-S-004","kind":"service","grooming_service_kind":null,"name":"Ultrassom abdominal","description":"Imagem abdominal com laudo interno.","cost_price":0,"markup_percent":0,"sale_price":180.00,"track_stock":false,"unit":"servico"},
      {"sku":"QA-S-005","kind":"grooming","grooming_service_kind":"bath","name":"Banho higienico","description":"Banho completo com secagem e finalizacao.","cost_price":0,"markup_percent":0,"sale_price":65.00,"track_stock":false,"unit":"atendimento"},
      {"sku":"QA-S-006","kind":"grooming","grooming_service_kind":"trim","name":"Tosa higienica","description":"Tosa de manutencao em areas sensiveis.","cost_price":0,"markup_percent":0,"sale_price":42.00,"track_stock":false,"unit":"atendimento"},
      {"sku":"QA-S-007","kind":"grooming","grooming_service_kind":"trim","name":"Tosa na tesoura","description":"Acabamento premium com tosa estilizada.","cost_price":0,"markup_percent":0,"sale_price":96.00,"track_stock":false,"unit":"atendimento"},
      {"sku":"QA-S-008","kind":"service","grooming_service_kind":null,"name":"Aplicacao de vacina","description":"Aplicacao com triagem e registro de lote.","cost_price":0,"markup_percent":0,"sale_price":58.00,"track_stock":false,"unit":"servico"}
    ]'::jsonb
  ) as src(
    sku text,
    kind text,
    grooming_service_kind text,
    name text,
    description text,
    cost_price numeric,
    markup_percent numeric,
    sale_price numeric,
    track_stock boolean,
    unit text
  )
  where not exists (
    select 1
    from public.catalog_items existing
    where existing.clinic_id = v_clinic_id
      and existing.sku = src.sku
  );

  insert into public.stock_movements (
    clinic_id,
    catalog_item_id,
    movement_type,
    quantity,
    unit_cost,
    reason,
    reference_type,
    created_by
  )
  select
    v_clinic_id,
    item.id,
    src.movement_type::public.stock_movement_type,
    src.quantity,
    src.unit_cost,
    src.reason,
    'seed_test',
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"sequence":1,"sku":"QA-P-001","movement_type":"in","quantity":18,"unit_cost":52.40,"reason":"[SEED TEST] reposicao inicial antipulgas"},
      {"sequence":2,"sku":"QA-P-001","movement_type":"out","quantity":3,"unit_cost":52.40,"reason":"[SEED TEST] consumo ambulatorial antipulgas"},
      {"sequence":3,"sku":"QA-P-002","movement_type":"in","quantity":32,"unit_cost":18.90,"reason":"[SEED TEST] reposicao inicial vermifugo"},
      {"sequence":4,"sku":"QA-P-002","movement_type":"out","quantity":6,"unit_cost":18.90,"reason":"[SEED TEST] consumo rotina vermifugo"},
      {"sequence":5,"sku":"QA-P-003","movement_type":"in","quantity":14,"unit_cost":24.80,"reason":"[SEED TEST] reposicao inicial shampoo"},
      {"sequence":6,"sku":"QA-P-003","movement_type":"adjustment_minus","quantity":1,"unit_cost":24.80,"reason":"[SEED TEST] ajuste perda shampoo"},
      {"sequence":7,"sku":"QA-P-004","movement_type":"in","quantity":10,"unit_cost":16.70,"reason":"[SEED TEST] reposicao inicial otologico"},
      {"sequence":8,"sku":"QA-P-005","movement_type":"in","quantity":11,"unit_cost":58.20,"reason":"[SEED TEST] reposicao inicial suplemento"},
      {"sequence":9,"sku":"QA-P-006","movement_type":"in","quantity":48,"unit_cost":6.20,"reason":"[SEED TEST] reposicao inicial sache"},
      {"sequence":10,"sku":"QA-P-006","movement_type":"out","quantity":9,"unit_cost":6.20,"reason":"[SEED TEST] consumo rotina sache"},
      {"sequence":11,"sku":"QA-P-007","movement_type":"in","quantity":12,"unit_cost":11.30,"reason":"[SEED TEST] reposicao inicial colar"},
      {"sequence":12,"sku":"QA-P-008","movement_type":"in","quantity":7,"unit_cost":22.10,"reason":"[SEED TEST] reposicao inicial spray"}
    ]'::jsonb
  ) as src(
    sequence integer,
    sku text,
    movement_type text,
    quantity numeric,
    unit_cost numeric,
    reason text
  )
  join public.catalog_items item
    on item.clinic_id = v_clinic_id
   and item.sku = src.sku
  where not exists (
    select 1
    from public.stock_movements movement
    where movement.clinic_id = v_clinic_id
      and movement.catalog_item_id = item.id
      and movement.reason = src.reason
      and movement.reference_type = 'seed_test'
  )
  order by src.sequence;

  insert into public.packages (
    clinic_id,
    code,
    name,
    description,
    validity_days,
    fixed_points_bonus,
    total_price,
    created_by
  )
  select
    v_clinic_id,
    src.code,
    src.name,
    src.description,
    src.validity_days,
    src.fixed_points_bonus,
    src.total_price,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"code":"QA-PKG-001","name":"Banho Mensal Prime","description":"4 banhos e 2 tosas higienicas com prioridade de agenda.","validity_days":45,"fixed_points_bonus":40,"total_price":328.00},
      {"code":"QA-PKG-002","name":"Check-up Senior","description":"Consulta, hemograma e ultrassom para revisao anual.","validity_days":60,"fixed_points_bonus":65,"total_price":360.00},
      {"code":"QA-PKG-003","name":"Filhote Protegido","description":"Acompanhamento clinico e aplicacoes do ciclo inicial.","validity_days":120,"fixed_points_bonus":55,"total_price":310.00}
    ]'::jsonb
  ) as src(
    code text,
    name text,
    description text,
    validity_days integer,
    fixed_points_bonus integer,
    total_price numeric
  )
  where not exists (
    select 1
    from public.packages existing
    where existing.clinic_id = v_clinic_id
      and existing.code = src.code
  );

  insert into public.package_items (
    clinic_id,
    package_id,
    catalog_item_id,
    quantity,
    unit_price,
    created_by
  )
  select
    v_clinic_id,
    pkg.id,
    item.id,
    src.quantity,
    src.unit_price,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"package_code":"QA-PKG-001","sku":"QA-S-005","quantity":4,"unit_price":65.00},
      {"package_code":"QA-PKG-001","sku":"QA-S-006","quantity":2,"unit_price":34.00},
      {"package_code":"QA-PKG-002","sku":"QA-S-001","quantity":1,"unit_price":125.00},
      {"package_code":"QA-PKG-002","sku":"QA-S-003","quantity":1,"unit_price":70.00},
      {"package_code":"QA-PKG-002","sku":"QA-S-004","quantity":1,"unit_price":165.00},
      {"package_code":"QA-PKG-003","sku":"QA-S-001","quantity":2,"unit_price":118.00},
      {"package_code":"QA-PKG-003","sku":"QA-S-008","quantity":2,"unit_price":48.00},
      {"package_code":"QA-PKG-003","sku":"QA-P-002","quantity":1,"unit_price":26.00}
    ]'::jsonb
  ) as src(
    package_code text,
    sku text,
    quantity numeric,
    unit_price numeric
  )
  join public.packages pkg
    on pkg.clinic_id = v_clinic_id
   and pkg.code = src.package_code
  join public.catalog_items item
    on item.clinic_id = v_clinic_id
   and item.sku = src.sku
  where not exists (
    select 1
    from public.package_items existing
    where existing.package_id = pkg.id
      and existing.catalog_item_id = item.id
  );

  insert into public.customers (
    clinic_id,
    full_name,
    document,
    email,
    phone,
    notes,
    created_by
  )
  select
    v_clinic_id,
    src.full_name,
    src.document,
    src.email,
    src.phone,
    src.notes,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"full_name":"Mariana Alves","document":"15233456790","email":"mariana.alves@qa.covet.test","phone":"11987654321","notes":"[SEED TEST] Cliente recorrente de banho e fidelidade."},
      {"full_name":"Ricardo Lima","document":"23744567801","email":"ricardo.lima@qa.covet.test","phone":"11986543210","notes":"[SEED TEST] Tutor com perfil de check-up anual."},
      {"full_name":"Fernanda Costa","document":"31455678912","email":"fernanda.costa@qa.covet.test","phone":"11985432109","notes":"[SEED TEST] Tutor de casos cirurgicos e pos-operatorio."},
      {"full_name":"Joao Mendes","document":"40166789023","email":"joao.mendes@qa.covet.test","phone":"11984321098","notes":"[SEED TEST] Tutor de caso dermatologico recorrente."},
      {"full_name":"Camila Rocha","document":"51877890134","email":"camila.rocha@qa.covet.test","phone":"11983210987","notes":"[SEED TEST] Tutora de filhote em ciclo vacinal."},
      {"full_name":"Bruno Tavares","document":"62588901245","email":"bruno.tavares@qa.covet.test","phone":"11982109876","notes":"[SEED TEST] Cliente com exame de imagem pendente."},
      {"full_name":"Larissa Oliveira","document":"73299012356","email":"larissa.oliveira@qa.covet.test","phone":"11981098765","notes":"[SEED TEST] Tutora com retorno clinico frequente."},
      {"full_name":"Felipe Souza","document":"84910123467","email":"felipe.souza@qa.covet.test","phone":"11989987654","notes":"[SEED TEST] Cliente de rotina clinica e exames."},
      {"full_name":"Patricia Gomes","document":"95621234578","email":"patricia.gomes@qa.covet.test","phone":"11988876543","notes":"[SEED TEST] Tutora com pets senior e cuidados continuos."},
      {"full_name":"Gustavo Nunes","document":"16332345689","email":"gustavo.nunes@qa.covet.test","phone":"11987765432","notes":"[SEED TEST] Cliente com historico de cirurgia ortopedica."},
      {"full_name":"Juliana Barros","document":"27043456790","email":"juliana.barros@qa.covet.test","phone":"11986654321","notes":"[SEED TEST] Cliente com uso de pontos de fidelidade."},
      {"full_name":"Tiago Ribeiro","document":"38754567801","email":"tiago.ribeiro@qa.covet.test","phone":"11985543210","notes":"[SEED TEST] Tutor de novos agendamentos e banho."}
    ]'::jsonb
  ) as src(
    full_name text,
    document text,
    email text,
    phone text,
    notes text
  )
  where not exists (
    select 1
    from public.customers existing
    where existing.clinic_id = v_clinic_id
      and existing.document = src.document
  );

  insert into public.pets (
    clinic_id,
    customer_id,
    name,
    species,
    breed,
    sex,
    birth_date,
    weight_kg,
    notes,
    created_by
  )
  select
    v_clinic_id,
    customer.id,
    src.name,
    src.species,
    src.breed,
    src.sex,
    current_date - make_interval(days => src.age_days),
    src.weight_kg,
    src.notes,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"customer_document":"15233456790","name":"Aurora","species":"Canino","breed":"Shih-tzu","sex":"F","age_days":1320,"weight_kg":6.250,"notes":"[SEED TEST] pet-aurora"},
      {"customer_document":"15233456790","name":"Romeu","species":"Felino","breed":"SRD","sex":"M","age_days":920,"weight_kg":4.800,"notes":"[SEED TEST] pet-romeu"},
      {"customer_document":"23744567801","name":"Nina","species":"Canino","breed":"Lhasa Apso","sex":"F","age_days":2740,"weight_kg":7.100,"notes":"[SEED TEST] pet-nina"},
      {"customer_document":"23744567801","name":"Luke","species":"Canino","breed":"Golden Retriever","sex":"M","age_days":1860,"weight_kg":28.400,"notes":"[SEED TEST] pet-luke"},
      {"customer_document":"31455678912","name":"Luna","species":"Canino","breed":"Bulldog Frances","sex":"F","age_days":1670,"weight_kg":12.300,"notes":"[SEED TEST] pet-luna"},
      {"customer_document":"40166789023","name":"Bento","species":"Canino","breed":"West Highland White Terrier","sex":"M","age_days":2210,"weight_kg":8.550,"notes":"[SEED TEST] pet-bento"},
      {"customer_document":"51877890134","name":"Mel","species":"Canino","breed":"Poodle","sex":"F","age_days":240,"weight_kg":3.100,"notes":"[SEED TEST] pet-mel"},
      {"customer_document":"51877890134","name":"Kiwi","species":"Felino","breed":"SRD","sex":"M","age_days":180,"weight_kg":2.600,"notes":"[SEED TEST] pet-kiwi"},
      {"customer_document":"62588901245","name":"Oliver","species":"Felino","breed":"Maine Coon","sex":"M","age_days":1460,"weight_kg":7.900,"notes":"[SEED TEST] pet-oliver"},
      {"customer_document":"73299012356","name":"Bel","species":"Canino","breed":"Beagle","sex":"F","age_days":1980,"weight_kg":11.200,"notes":"[SEED TEST] pet-bel"},
      {"customer_document":"84910123467","name":"Simba","species":"Felino","breed":"SRD","sex":"M","age_days":1240,"weight_kg":5.350,"notes":"[SEED TEST] pet-simba"},
      {"customer_document":"95621234578","name":"Fred","species":"Canino","breed":"Cocker Spaniel","sex":"M","age_days":2890,"weight_kg":13.900,"notes":"[SEED TEST] pet-fred"},
      {"customer_document":"95621234578","name":"Cacau","species":"Canino","breed":"Maltese","sex":"F","age_days":1550,"weight_kg":4.450,"notes":"[SEED TEST] pet-cacau"},
      {"customer_document":"16332345689","name":"Theo","species":"Canino","breed":"Labrador","sex":"M","age_days":1120,"weight_kg":26.800,"notes":"[SEED TEST] pet-theo"},
      {"customer_document":"27043456790","name":"Mia","species":"Felino","breed":"Siamese","sex":"F","age_days":980,"weight_kg":4.100,"notes":"[SEED TEST] pet-mia"},
      {"customer_document":"38754567801","name":"Noah","species":"Canino","breed":"Spitz Alemao","sex":"M","age_days":640,"weight_kg":5.800,"notes":"[SEED TEST] pet-noah"}
    ]'::jsonb
  ) as src(
    customer_document text,
    name text,
    species text,
    breed text,
    sex text,
    age_days integer,
    weight_kg numeric,
    notes text
  )
  join public.customers customer
    on customer.clinic_id = v_clinic_id
   and customer.document = src.customer_document
  where not exists (
    select 1
    from public.pets existing
    where existing.clinic_id = v_clinic_id
      and existing.notes = src.notes
  );

  insert into public.customer_packages (
    clinic_id,
    customer_id,
    package_id,
    status,
    start_date,
    expires_at,
    notes,
    created_by
  )
  select
    v_clinic_id,
    customer.id,
    pkg.id,
    src.status::public.customer_package_status,
    current_date + src.start_offset_days,
    current_date + src.expire_offset_days,
    src.notes,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"customer_document":"15233456790","package_code":"QA-PKG-001","status":"active","start_offset_days":-8,"expire_offset_days":37,"notes":"[SEED TEST] pacote-banho-mariana"},
      {"customer_document":"23744567801","package_code":"QA-PKG-002","status":"active","start_offset_days":-20,"expire_offset_days":40,"notes":"[SEED TEST] pacote-checkup-ricardo"},
      {"customer_document":"51877890134","package_code":"QA-PKG-003","status":"active","start_offset_days":-12,"expire_offset_days":98,"notes":"[SEED TEST] pacote-filhote-camila"},
      {"customer_document":"27043456790","package_code":"QA-PKG-001","status":"paused","start_offset_days":-15,"expire_offset_days":22,"notes":"[SEED TEST] pacote-banho-juliana"}
    ]'::jsonb
  ) as src(
    customer_document text,
    package_code text,
    status text,
    start_offset_days integer,
    expire_offset_days integer,
    notes text
  )
  join public.customers customer
    on customer.clinic_id = v_clinic_id
   and customer.document = src.customer_document
  join public.packages pkg
    on pkg.clinic_id = v_clinic_id
   and pkg.code = src.package_code
  where not exists (
    select 1
    from public.customer_packages existing
    where existing.clinic_id = v_clinic_id
      and existing.notes = src.notes
  );

  insert into public.appointments (
    clinic_id,
    customer_id,
    pet_id,
    professional_id,
    appointment_type,
    scheduled_start,
    scheduled_end,
    status,
    cancellation_reason,
    notes,
    grooming_service_mode,
    grooming_bath_catalog_item_id,
    grooming_bath_label,
    grooming_bath_price,
    grooming_trim_catalog_item_id,
    grooming_trim_label,
    grooming_trim_price,
    created_by
  )
  select
    v_clinic_id,
    customer.id,
    pet.id,
    null,
    src.appointment_type::public.appointment_type,
    date_trunc('day', now()) + make_interval(days => src.day_offset, hours => src.hour_of_day, mins => src.minute_of_hour),
    date_trunc('day', now()) + make_interval(days => src.day_offset, hours => src.hour_of_day, mins => src.minute_of_hour + src.duration_minutes),
    src.status::public.appointment_status,
    src.cancellation_reason,
    src.notes,
    src.grooming_service_mode,
    bath_item.id,
    src.grooming_bath_label,
    src.grooming_bath_price,
    trim_item.id,
    src.grooming_trim_label,
    src.grooming_trim_price,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"customer_document":"15233456790","pet_note":"[SEED TEST] pet-aurora","appointment_type":"consultation","day_offset":-2,"hour_of_day":9,"minute_of_hour":0,"duration_minutes":50,"status":"completed","cancellation_reason":null,"notes":"[SEED TEST] appt-consulta-aurora"},
      {"customer_document":"23744567801","pet_note":"[SEED TEST] pet-nina","appointment_type":"consultation","day_offset":0,"hour_of_day":10,"minute_of_hour":15,"duration_minutes":40,"status":"in_progress","cancellation_reason":null,"notes":"[SEED TEST] appt-retorno-nina"},
      {"customer_document":"40166789023","pet_note":"[SEED TEST] pet-bento","appointment_type":"consultation","day_offset":1,"hour_of_day":11,"minute_of_hour":0,"duration_minutes":45,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-dermato-bento"},
      {"customer_document":"31455678912","pet_note":"[SEED TEST] pet-luna","appointment_type":"surgery","day_offset":5,"hour_of_day":8,"minute_of_hour":30,"duration_minutes":120,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-cirurgia-luna"},
      {"customer_document":"51877890134","pet_note":"[SEED TEST] pet-mel","appointment_type":"vaccine","day_offset":-1,"hour_of_day":15,"minute_of_hour":0,"duration_minutes":25,"status":"completed","cancellation_reason":null,"notes":"[SEED TEST] appt-vacina-mel"},
      {"customer_document":"15233456790","pet_note":"[SEED TEST] pet-romeu","appointment_type":"exam","day_offset":-1,"hour_of_day":13,"minute_of_hour":20,"duration_minutes":35,"status":"completed","cancellation_reason":null,"notes":"[SEED TEST] appt-exame-romeu"},
      {"customer_document":"15233456790","pet_note":"[SEED TEST] pet-aurora","appointment_type":"grooming","day_offset":0,"hour_of_day":14,"minute_of_hour":0,"duration_minutes":70,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-banho-aurora","grooming_service_mode":"bath","grooming_bath_sku":"QA-S-005","grooming_bath_label":"Banho higienico","grooming_bath_price":65.00,"grooming_trim_sku":null,"grooming_trim_label":null,"grooming_trim_price":null},
      {"customer_document":"23744567801","pet_note":"[SEED TEST] pet-luke","appointment_type":"grooming","day_offset":1,"hour_of_day":11,"minute_of_hour":30,"duration_minutes":80,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-banho-luke","grooming_service_mode":"bath_trim","grooming_bath_sku":"QA-S-005","grooming_bath_label":"Banho higienico","grooming_bath_price":65.00,"grooming_trim_sku":"QA-S-006","grooming_trim_label":"Tosa higienica","grooming_trim_price":42.00},
      {"customer_document":"95621234578","pet_note":"[SEED TEST] pet-cacau","appointment_type":"grooming","day_offset":4,"hour_of_day":10,"minute_of_hour":0,"duration_minutes":75,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-banho-cacau","grooming_service_mode":"bath","grooming_bath_sku":"QA-S-005","grooming_bath_label":"Banho higienico","grooming_bath_price":65.00,"grooming_trim_sku":null,"grooming_trim_label":null,"grooming_trim_price":null},
      {"customer_document":"95621234578","pet_note":"[SEED TEST] pet-fred","appointment_type":"grooming","day_offset":-3,"hour_of_day":16,"minute_of_hour":0,"duration_minutes":65,"status":"completed","cancellation_reason":null,"notes":"[SEED TEST] appt-banho-fred","grooming_service_mode":"bath_trim","grooming_bath_sku":"QA-S-005","grooming_bath_label":"Banho higienico","grooming_bath_price":65.00,"grooming_trim_sku":"QA-S-007","grooming_trim_label":"Tosa na tesoura","grooming_trim_price":96.00},
      {"customer_document":"38754567801","pet_note":"[SEED TEST] pet-noah","appointment_type":"grooming","day_offset":2,"hour_of_day":9,"minute_of_hour":40,"duration_minutes":60,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-tosa-noah","grooming_service_mode":"trim","grooming_bath_sku":null,"grooming_bath_label":null,"grooming_bath_price":null,"grooming_trim_sku":"QA-S-006","grooming_trim_label":"Tosa higienica","grooming_trim_price":42.00},
      {"customer_document":"27043456790","pet_note":"[SEED TEST] pet-mia","appointment_type":"consultation","day_offset":1,"hour_of_day":17,"minute_of_hour":0,"duration_minutes":45,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-consulta-mia"},
      {"customer_document":"51877890134","pet_note":"[SEED TEST] pet-kiwi","appointment_type":"vaccine","day_offset":3,"hour_of_day":10,"minute_of_hour":30,"duration_minutes":20,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-vacina-kiwi"},
      {"customer_document":"62588901245","pet_note":"[SEED TEST] pet-oliver","appointment_type":"exam","day_offset":1,"hour_of_day":8,"minute_of_hour":45,"duration_minutes":30,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-exame-oliver"},
      {"customer_document":"73299012356","pet_note":"[SEED TEST] pet-bel","appointment_type":"consultation","day_offset":-5,"hour_of_day":9,"minute_of_hour":10,"duration_minutes":45,"status":"completed","cancellation_reason":null,"notes":"[SEED TEST] appt-consulta-bel"},
      {"customer_document":"16332345689","pet_note":"[SEED TEST] pet-theo","appointment_type":"vaccine","day_offset":-7,"hour_of_day":15,"minute_of_hour":20,"duration_minutes":20,"status":"cancelled","cancellation_reason":"Tutor solicitou remarcacao apos viagem.","notes":"[SEED TEST] appt-vacina-theo"},
      {"customer_document":"84910123467","pet_note":"[SEED TEST] pet-simba","appointment_type":"exam","day_offset":-2,"hour_of_day":11,"minute_of_hour":30,"duration_minutes":40,"status":"completed","cancellation_reason":null,"notes":"[SEED TEST] appt-exame-simba"},
      {"customer_document":"62588901245","pet_note":"[SEED TEST] pet-oliver","appointment_type":"consultation","day_offset":6,"hour_of_day":14,"minute_of_hour":10,"duration_minutes":40,"status":"scheduled","cancellation_reason":null,"notes":"[SEED TEST] appt-revisao-oliver"}
    ]'::jsonb
  ) as src(
    customer_document text,
    pet_note text,
    appointment_type text,
    day_offset integer,
    hour_of_day integer,
    minute_of_hour integer,
    duration_minutes integer,
    status text,
    cancellation_reason text,
    notes text,
    grooming_service_mode text,
    grooming_bath_sku text,
    grooming_bath_label text,
    grooming_bath_price numeric,
    grooming_trim_sku text,
    grooming_trim_label text,
    grooming_trim_price numeric
  )
  join public.customers customer
    on customer.clinic_id = v_clinic_id
   and customer.document = src.customer_document
  join public.pets pet
    on pet.clinic_id = v_clinic_id
   and pet.notes = src.pet_note
  left join public.catalog_items bath_item
    on bath_item.clinic_id = v_clinic_id
   and bath_item.sku = src.grooming_bath_sku
  left join public.catalog_items trim_item
    on trim_item.clinic_id = v_clinic_id
   and trim_item.sku = src.grooming_trim_sku
  where not exists (
    select 1
    from public.appointments existing
    where existing.clinic_id = v_clinic_id
      and existing.notes = src.notes
  );

  insert into public.appointment_clinical_notes (
    clinic_id,
    appointment_id,
    note_type,
    note,
    is_private,
    created_by
  )
  select
    v_clinic_id,
    appointment.id,
    src.note_type,
    src.note,
    src.is_private,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"appointment_note":"[SEED TEST] appt-retorno-nina","note_type":"evolution","note":"[SEED TEST] Paciente com melhora clinica apos troca de dieta. Manter retorno em 7 dias.","is_private":false},
      {"appointment_note":"[SEED TEST] appt-dermato-bento","note_type":"evolution","note":"[SEED TEST] Pele com resposta parcial ao protocolo. Solicitar banho medicamentoso semanal.","is_private":false},
      {"appointment_note":"[SEED TEST] appt-consulta-bel","note_type":"evolution","note":"[SEED TEST] Exame fisico sem alteracoes graves. Repetir hemograma em 30 dias.","is_private":false},
      {"appointment_note":"[SEED TEST] appt-cirurgia-luna","note_type":"planning","note":"[SEED TEST] Jejum confirmado. Checklist de material cirurgico revisado.","is_private":true},
      {"appointment_note":"[SEED TEST] appt-exame-romeu","note_type":"evolution","note":"[SEED TEST] Tutor orientado sobre preparo e liberado apos coleta.","is_private":false},
      {"appointment_note":"[SEED TEST] appt-banho-fred","note_type":"handoff","note":"[SEED TEST] Finalizacao concluida com secagem completa e observacao de pele normal.","is_private":false}
    ]'::jsonb
  ) as src(
    appointment_note text,
    note_type text,
    note text,
    is_private boolean
  )
  join public.appointments appointment
    on appointment.clinic_id = v_clinic_id
   and appointment.notes = src.appointment_note
  where not exists (
    select 1
    from public.appointment_clinical_notes existing
    where existing.clinic_id = v_clinic_id
      and existing.appointment_id = appointment.id
      and existing.note = src.note
  );

  insert into public.vaccinations (
    clinic_id,
    customer_id,
    pet_id,
    appointment_id,
    vaccine_name,
    dose,
    application_date,
    next_due_date,
    status,
    batch_number,
    manufacturer,
    notes,
    created_by
  )
  select
    v_clinic_id,
    customer.id,
    pet.id,
    appointment.id,
    src.vaccine_name,
    src.dose,
    null,
    current_date + src.next_due_offset_days,
    'scheduled',
    src.batch_number,
    src.manufacturer,
    src.notes,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"customer_document":"15233456790","pet_note":"[SEED TEST] pet-aurora","appointment_note":null,"vaccine_name":"V10","dose":"Anual","next_due_offset_days":305,"batch_number":"QA-V10-001","manufacturer":"VetLife","notes":"[SEED TEST] vacc-aurora-v10"},
      {"customer_document":"51877890134","pet_note":"[SEED TEST] pet-mel","appointment_note":"[SEED TEST] appt-vacina-mel","vaccine_name":"V4","dose":"Dose 2","next_due_offset_days":335,"batch_number":"QA-V4-019","manufacturer":"PetBiotec","notes":"[SEED TEST] vacc-mel-v4"},
      {"customer_document":"51877890134","pet_note":"[SEED TEST] pet-kiwi","appointment_note":"[SEED TEST] appt-vacina-kiwi","vaccine_name":"V5","dose":"Dose 1","next_due_offset_days":3,"batch_number":"QA-V5-021","manufacturer":"PetBiotec","notes":"[SEED TEST] vacc-kiwi-v5"},
      {"customer_document":"16332345689","pet_note":"[SEED TEST] pet-theo","appointment_note":"[SEED TEST] appt-vacina-theo","vaccine_name":"Antirrabica","dose":"Anual","next_due_offset_days":-2,"batch_number":"QA-RAIVA-04","manufacturer":"ImmunoVet","notes":"[SEED TEST] vacc-theo-rabica"},
      {"customer_document":"31455678912","pet_note":"[SEED TEST] pet-luna","appointment_note":null,"vaccine_name":"Giardia","dose":"Reforco","next_due_offset_days":-15,"batch_number":"QA-GIA-77","manufacturer":"BioCanis","notes":"[SEED TEST] vacc-luna-giardia"},
      {"customer_document":"84910123467","pet_note":"[SEED TEST] pet-simba","appointment_note":null,"vaccine_name":"Antirrabica","dose":"Anual","next_due_offset_days":245,"batch_number":"QA-RAIVA-11","manufacturer":"ImmunoVet","notes":"[SEED TEST] vacc-simba-rabica"},
      {"customer_document":"27043456790","pet_note":"[SEED TEST] pet-mia","appointment_note":null,"vaccine_name":"V10","dose":"Anual","next_due_offset_days":12,"batch_number":"QA-V10-072","manufacturer":"VetLife","notes":"[SEED TEST] vacc-mia-v10"},
      {"customer_document":"38754567801","pet_note":"[SEED TEST] pet-noah","appointment_note":null,"vaccine_name":"V8","dose":"Reforco","next_due_offset_days":20,"batch_number":"QA-V8-031","manufacturer":"VetLife","notes":"[SEED TEST] vacc-noah-v8"}
    ]'::jsonb
  ) as src(
    customer_document text,
    pet_note text,
    appointment_note text,
    vaccine_name text,
    dose text,
    next_due_offset_days integer,
    batch_number text,
    manufacturer text,
    notes text
  )
  join public.customers customer
    on customer.clinic_id = v_clinic_id
   and customer.document = src.customer_document
  join public.pets pet
    on pet.clinic_id = v_clinic_id
   and pet.notes = src.pet_note
  left join public.appointments appointment
    on appointment.clinic_id = v_clinic_id
   and appointment.notes = src.appointment_note
  where not exists (
    select 1
    from public.vaccinations existing
    where existing.clinic_id = v_clinic_id
      and existing.notes = src.notes
  );

  update public.vaccinations
  set
    status = 'completed',
    application_date = current_date - 60,
    next_due_date = current_date + 305
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] vacc-aurora-v10'
    and status = 'scheduled';

  update public.vaccinations
  set
    status = 'completed',
    application_date = current_date - 30,
    next_due_date = current_date + 335
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] vacc-mel-v4'
    and status = 'scheduled';

  update public.vaccinations
  set status = 'cancelled'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] vacc-theo-rabica'
    and status = 'scheduled';

  update public.vaccinations
  set status = 'overdue'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] vacc-luna-giardia'
    and status = 'scheduled';

  update public.vaccinations
  set
    status = 'completed',
    application_date = current_date - 120,
    next_due_date = current_date + 245
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] vacc-simba-rabica'
    and status = 'scheduled';

  insert into public.exam_orders (
    clinic_id,
    customer_id,
    pet_id,
    appointment_id,
    exam_name,
    exam_category,
    laboratory_name,
    requested_date,
    result_due_date,
    status,
    notes,
    created_by
  )
  select
    v_clinic_id,
    customer.id,
    pet.id,
    appointment.id,
    src.exam_name,
    src.exam_category,
    src.laboratory_name,
    current_date + src.request_offset_days,
    current_date + src.due_offset_days,
    'requested',
    src.notes,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"customer_document":"15233456790","pet_note":"[SEED TEST] pet-romeu","appointment_note":"[SEED TEST] appt-exame-romeu","exam_name":"Hemograma completo","exam_category":"Hematologia","laboratory_name":"Lab Vet Prime","request_offset_days":-1,"due_offset_days":1,"notes":"[SEED TEST] exam-romeu-hemograma"},
      {"customer_document":"62588901245","pet_note":"[SEED TEST] pet-oliver","appointment_note":"[SEED TEST] appt-exame-oliver","exam_name":"Ultrassom abdominal","exam_category":"Imagem","laboratory_name":"Centro Diagnostico Vet","request_offset_days":1,"due_offset_days":3,"notes":"[SEED TEST] exam-oliver-usg"},
      {"customer_document":"84910123467","pet_note":"[SEED TEST] pet-simba","appointment_note":"[SEED TEST] appt-exame-simba","exam_name":"Bioquimico completo","exam_category":"Laboratorio","laboratory_name":"Lab Vet Prime","request_offset_days":-2,"due_offset_days":1,"notes":"[SEED TEST] exam-simba-bioquimico"},
      {"customer_document":"31455678912","pet_note":"[SEED TEST] pet-luna","appointment_note":null,"exam_name":"Painel pre-operatorio","exam_category":"Pre-op","laboratory_name":"Lab Vet Prime","request_offset_days":0,"due_offset_days":2,"notes":"[SEED TEST] exam-luna-preop"},
      {"customer_document":"73299012356","pet_note":"[SEED TEST] pet-bel","appointment_note":null,"exam_name":"Hemograma de controle","exam_category":"Hematologia","laboratory_name":"Lab Vet Prime","request_offset_days":-6,"due_offset_days":-4,"notes":"[SEED TEST] exam-bel-controle"},
      {"customer_document":"27043456790","pet_note":"[SEED TEST] pet-mia","appointment_note":null,"exam_name":"Coproparasitologico","exam_category":"Laboratorio","laboratory_name":"Lab Vet Prime","request_offset_days":0,"due_offset_days":4,"notes":"[SEED TEST] exam-mia-copro"}
    ]'::jsonb
  ) as src(
    customer_document text,
    pet_note text,
    appointment_note text,
    exam_name text,
    exam_category text,
    laboratory_name text,
    request_offset_days integer,
    due_offset_days integer,
    notes text
  )
  join public.customers customer
    on customer.clinic_id = v_clinic_id
   and customer.document = src.customer_document
  join public.pets pet
    on pet.clinic_id = v_clinic_id
   and pet.notes = src.pet_note
  left join public.appointments appointment
    on appointment.clinic_id = v_clinic_id
   and appointment.notes = src.appointment_note
  where not exists (
    select 1
    from public.exam_orders existing
    where existing.clinic_id = v_clinic_id
      and existing.notes = src.notes
  );

  update public.exam_orders
  set
    status = 'completed',
    collection_date = requested_date,
    result_date = requested_date + 1,
    result_summary = 'Hemograma dentro dos parametros esperados para o porte.'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] exam-romeu-hemograma'
    and status = 'requested';

  update public.exam_orders
  set
    status = 'processing',
    collection_date = requested_date
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] exam-simba-bioquimico'
    and status = 'requested';

  update public.exam_orders
  set
    status = 'collected',
    collection_date = requested_date
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] exam-luna-preop'
    and status = 'requested';

  update public.exam_orders
  set
    status = 'completed',
    collection_date = requested_date,
    result_date = requested_date + 1,
    result_summary = 'Serie vermelha e branca sem alteracoes relevantes.'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] exam-bel-controle'
    and status = 'requested';

  insert into public.quotes (
    clinic_id,
    customer_id,
    pet_id,
    title,
    expires_at,
    notes,
    created_by
  )
  select
    v_clinic_id,
    customer.id,
    pet.id,
    src.title,
    current_date + src.validity_days,
    src.notes,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"customer_document":"15233456790","pet_note":"[SEED TEST] pet-aurora","title":"Pacote Banho Prime - marco","validity_days":10,"notes":"[SEED TEST] quote-banho-prime"},
      {"customer_document":"23744567801","pet_note":"[SEED TEST] pet-nina","title":"Check-up anual senior","validity_days":15,"notes":"[SEED TEST] quote-checkup-senior"},
      {"customer_document":"51877890134","pet_note":"[SEED TEST] pet-mel","title":"Plano vacinal do filhote","validity_days":8,"notes":"[SEED TEST] quote-plano-vacinal"},
      {"customer_document":"31455678912","pet_note":"[SEED TEST] pet-luna","title":"Cirurgia e pos-operatorio","validity_days":5,"notes":"[SEED TEST] quote-cirurgia"},
      {"customer_document":"40166789023","pet_note":"[SEED TEST] pet-bento","title":"Tratamento dermatologico completo","validity_days":12,"notes":"[SEED TEST] quote-dermato"},
      {"customer_document":"27043456790","pet_note":"[SEED TEST] pet-mia","title":"Combo com fidelidade aplicada","validity_days":6,"notes":"[SEED TEST] quote-fidelidade"}
    ]'::jsonb
  ) as src(
    customer_document text,
    pet_note text,
    title text,
    validity_days integer,
    notes text
  )
  join public.customers customer
    on customer.clinic_id = v_clinic_id
   and customer.document = src.customer_document
  join public.pets pet
    on pet.clinic_id = v_clinic_id
   and pet.notes = src.pet_note
  where not exists (
    select 1
    from public.quotes existing
    where existing.clinic_id = v_clinic_id
      and existing.notes = src.notes
  );

  insert into public.quote_items (
    clinic_id,
    quote_id,
    item_type,
    catalog_item_id,
    package_id,
    vaccination_id,
    description,
    quantity,
    unit_price,
    item_discount,
    created_by
  )
  select
    v_clinic_id,
    quote.id,
    src.item_type::public.quote_item_type,
    item.id,
    pkg.id,
    vacc.id,
    src.description,
    src.quantity,
    src.unit_price,
    src.item_discount,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"quote_note":"[SEED TEST] quote-banho-prime","item_type":"package","package_code":"QA-PKG-001","sku":null,"vaccination_note":null,"description":"","quantity":1,"unit_price":328.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-checkup-senior","item_type":"service","package_code":null,"sku":"QA-S-001","vaccination_note":null,"description":"","quantity":1,"unit_price":140.00,"item_discount":10.00},
      {"quote_note":"[SEED TEST] quote-checkup-senior","item_type":"service","package_code":null,"sku":"QA-S-003","vaccination_note":null,"description":"","quantity":1,"unit_price":75.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-checkup-senior","item_type":"service","package_code":null,"sku":"QA-S-004","vaccination_note":null,"description":"","quantity":1,"unit_price":180.00,"item_discount":15.00},
      {"quote_note":"[SEED TEST] quote-plano-vacinal","item_type":"vaccine","package_code":null,"sku":null,"vaccination_note":"[SEED TEST] vacc-mel-v4","description":"","quantity":1,"unit_price":118.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-plano-vacinal","item_type":"product","package_code":null,"sku":"QA-P-002","vaccination_note":null,"description":"","quantity":1,"unit_price":29.90,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-cirurgia","item_type":"service","package_code":null,"sku":"QA-S-001","vaccination_note":null,"description":"Consulta pre-cirurgica","quantity":1,"unit_price":140.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-cirurgia","item_type":"product","package_code":null,"sku":"QA-P-007","vaccination_note":null,"description":"","quantity":1,"unit_price":19.50,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-cirurgia","item_type":"product","package_code":null,"sku":"QA-P-008","vaccination_note":null,"description":"","quantity":1,"unit_price":36.20,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-cirurgia","item_type":"service","package_code":null,"sku":"QA-S-002","vaccination_note":null,"description":"Retorno pos-operatorio","quantity":1,"unit_price":90.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-dermato","item_type":"product","package_code":null,"sku":"QA-P-003","vaccination_note":null,"description":"","quantity":1,"unit_price":39.90,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-dermato","item_type":"product","package_code":null,"sku":"QA-P-004","vaccination_note":null,"description":"","quantity":1,"unit_price":28.10,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-dermato","item_type":"service","package_code":null,"sku":"QA-S-002","vaccination_note":null,"description":"","quantity":1,"unit_price":90.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-fidelidade","item_type":"grooming","package_code":null,"sku":"QA-S-005","vaccination_note":null,"description":"","quantity":1,"unit_price":65.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-fidelidade","item_type":"grooming","package_code":null,"sku":"QA-S-006","vaccination_note":null,"description":"","quantity":1,"unit_price":42.00,"item_discount":0},
      {"quote_note":"[SEED TEST] quote-fidelidade","item_type":"product","package_code":null,"sku":"QA-P-006","vaccination_note":null,"description":"","quantity":4,"unit_price":10.95,"item_discount":3.80}
    ]'::jsonb
  ) as src(
    quote_note text,
    item_type text,
    package_code text,
    sku text,
    vaccination_note text,
    description text,
    quantity numeric,
    unit_price numeric,
    item_discount numeric
  )
  join public.quotes quote
    on quote.clinic_id = v_clinic_id
   and quote.notes = src.quote_note
  left join public.catalog_items item
    on item.clinic_id = v_clinic_id
   and item.sku = src.sku
  left join public.packages pkg
    on pkg.clinic_id = v_clinic_id
   and pkg.code = src.package_code
  left join public.vaccinations vacc
    on vacc.clinic_id = v_clinic_id
   and vacc.notes = src.vaccination_note
  where not exists (
    select 1
    from public.quote_items existing
    where existing.clinic_id = v_clinic_id
      and existing.quote_id = quote.id
      and existing.description = case
        when src.description <> '' then src.description
        when src.package_code is not null then (select p.name from public.packages p where p.clinic_id = v_clinic_id and p.code = src.package_code)
        when src.sku is not null then (select c.name from public.catalog_items c where c.clinic_id = v_clinic_id and c.sku = src.sku)
        when src.vaccination_note is not null then (
          select 'Vacina: ' || v.vaccine_name || case when v.dose is not null and btrim(v.dose) <> '' then ' - ' || v.dose else '' end
          from public.vaccinations v
          where v.clinic_id = v_clinic_id
            and v.notes = src.vaccination_note
        )
        else src.description
      end
  );

  insert into public.loyalty_rules (
    clinic_id,
    name,
    points_factor,
    package_multiplier,
    redeem_percent_cap,
    redeem_value_per_point,
    expiration_days,
    is_active,
    is_default,
    created_by
  )
  select
    v_clinic_id,
    src.name,
    src.points_factor,
    src.package_multiplier,
    src.redeem_percent_cap,
    src.redeem_value_per_point,
    src.expiration_days,
    src.is_active,
    src.is_default,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"name":"Regra padrao","points_factor":1.25,"package_multiplier":1.40,"redeem_percent_cap":25,"redeem_value_per_point":0.10,"expiration_days":365,"is_active":true,"is_default":true},
      {"name":"Grooming VIP","points_factor":1.60,"package_multiplier":1.60,"redeem_percent_cap":30,"redeem_value_per_point":0.12,"expiration_days":240,"is_active":true,"is_default":false}
    ]'::jsonb
  ) as src(
    name text,
    points_factor numeric,
    package_multiplier numeric,
    redeem_percent_cap numeric,
    redeem_value_per_point numeric,
    expiration_days integer,
    is_active boolean,
    is_default boolean
  )
  where not exists (
    select 1
    from public.loyalty_rules existing
    where existing.clinic_id = v_clinic_id
      and existing.name = src.name
  );

  update public.loyalty_rules
  set is_default = (name = 'Regra padrao')
  where clinic_id = v_clinic_id;

  update public.customers customer
  set loyalty_rule_id = rule.id
  from public.loyalty_rules rule
  where customer.clinic_id = v_clinic_id
    and customer.clinic_id = rule.clinic_id
    and rule.name = 'Grooming VIP'
    and customer.document in ('15233456790', '27043456790')
    and customer.loyalty_rule_id is distinct from rule.id;

  insert into public.loyalty_rewards (
    clinic_id,
    name,
    description,
    points_cost,
    reward_type,
    discount_value,
    created_by
  )
  select
    v_clinic_id,
    src.name,
    src.description,
    src.points_cost,
    src.reward_type::public.loyalty_reward_type,
    src.discount_value,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"name":"Desconto de R$ 30","description":"Aplicacao direta de desconto no orcamento.","points_cost":300,"reward_type":"discount","discount_value":30.00},
      {"name":"Banho bonus","description":"Resgate promocional para clientes de grooming.","points_cost":450,"reward_type":"service","discount_value":65.00},
      {"name":"Voucher check-up","description":"Beneficio para uso em acoes sazonais.","points_cost":650,"reward_type":"voucher","discount_value":120.00}
    ]'::jsonb
  ) as src(
    name text,
    description text,
    points_cost integer,
    reward_type text,
    discount_value numeric
  )
  where not exists (
    select 1
    from public.loyalty_rewards existing
    where existing.clinic_id = v_clinic_id
      and existing.name = src.name
  );

  insert into public.loyalty_accounts (
    clinic_id,
    customer_id,
    created_by
  )
  select
    v_clinic_id,
    customer.id,
    v_actor_id
  from public.customers customer
  where customer.clinic_id = v_clinic_id
    and customer.document in ('15233456790', '23744567801', '27043456790')
  on conflict (clinic_id, customer_id) do nothing;

  insert into public.loyalty_ledger (
    clinic_id,
    loyalty_account_id,
    entry_type,
    points_delta,
    reason,
    reference_type,
    reference_id,
    expires_at,
    created_by
  )
  select
    v_clinic_id,
    account.id,
    'earn',
    src.points_delta,
    src.reason,
    'seed_bonus',
    customer.id,
    now() + interval '240 days',
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"customer_document":"15233456790","points_delta":450,"reason":"[SEED TEST] bonus fidelidade Mariana"},
      {"customer_document":"23744567801","points_delta":320,"reason":"[SEED TEST] bonus fidelidade Ricardo"},
      {"customer_document":"27043456790","points_delta":420,"reason":"[SEED TEST] bonus fidelidade Juliana"}
    ]'::jsonb
  ) as src(
    customer_document text,
    points_delta integer,
    reason text
  )
  join public.customers customer
    on customer.clinic_id = v_clinic_id
   and customer.document = src.customer_document
  join public.loyalty_accounts account
    on account.clinic_id = v_clinic_id
   and account.customer_id = customer.id
  where not exists (
    select 1
    from public.loyalty_ledger existing
    where existing.clinic_id = v_clinic_id
      and existing.reference_type = 'seed_bonus'
      and existing.reference_id = customer.id
  );

  update public.quotes
  set status = 'sent'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] quote-banho-prime'
    and status = 'draft';

  update public.quotes
  set status = 'approved'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] quote-checkup-senior'
    and status <> 'approved';

  update public.quotes
  set
    status = 'rejected',
    rejection_reason = 'Tutor decidiu aguardar o proximo ciclo.'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] quote-plano-vacinal'
    and status <> 'rejected';

  update public.quotes
  set status = 'converted'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] quote-cirurgia'
    and status <> 'converted';

  update public.quotes
  set status = 'sent'
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] quote-fidelidade'
    and status = 'draft';

  insert into public.quote_shares (
    clinic_id,
    quote_id,
    channel,
    recipient,
    message,
    delivery_status,
    sent_by
  )
  select
    v_clinic_id,
    quote.id,
    src.channel::public.quote_share_channel,
    src.recipient,
    src.message,
    src.delivery_status,
    v_actor_id
  from jsonb_to_recordset(
    '[
      {"quote_note":"[SEED TEST] quote-banho-prime","channel":"whatsapp","recipient":"5511987654321","message":"Envio de pacote de banho para aprovacao.","delivery_status":"sent"},
      {"quote_note":"[SEED TEST] quote-checkup-senior","channel":"email","recipient":"ricardo.lima@qa.covet.test","message":"Segue proposta completa do check-up anual.","delivery_status":"sent"},
      {"quote_note":"[SEED TEST] quote-cirurgia","channel":"whatsapp","recipient":"5511985432109","message":"Orcamento cirurgico confirmado com orientacoes de preparo.","delivery_status":"sent"},
      {"quote_note":"[SEED TEST] quote-fidelidade","channel":"whatsapp","recipient":"5511986654321","message":"Proposta com desconto de fidelidade para fechamento rapido.","delivery_status":"failed"}
    ]'::jsonb
  ) as src(
    quote_note text,
    channel text,
    recipient text,
    message text,
    delivery_status text
  )
  join public.quotes quote
    on quote.clinic_id = v_clinic_id
   and quote.notes = src.quote_note
  where not exists (
    select 1
    from public.quote_shares existing
    where existing.clinic_id = v_clinic_id
      and existing.quote_id = quote.id
      and existing.channel = src.channel::public.quote_share_channel
      and existing.recipient = src.recipient
  );

  update public.quotes
  set loyalty_discount = 30
  where clinic_id = v_clinic_id
    and notes = '[SEED TEST] quote-fidelidade'
    and loyalty_discount = 0;

  insert into public.loyalty_ledger (
    clinic_id,
    loyalty_account_id,
    entry_type,
    points_delta,
    reason,
    reference_type,
    reference_id,
    created_by
  )
  select
    v_clinic_id,
    account.id,
    'redeem',
    -300,
    '[SEED TEST] resgate fidelidade Juliana',
    'seed_redemption',
    quote.id,
    v_actor_id
  from public.customers customer
  join public.loyalty_accounts account
    on account.clinic_id = v_clinic_id
   and account.customer_id = customer.id
  join public.quotes quote
    on quote.clinic_id = v_clinic_id
   and quote.notes = '[SEED TEST] quote-fidelidade'
  where customer.clinic_id = v_clinic_id
    and customer.document = '27043456790'
    and not exists (
      select 1
      from public.loyalty_ledger existing
      where existing.clinic_id = v_clinic_id
        and existing.reference_type = 'seed_redemption'
        and existing.reference_id = quote.id
    );

  insert into public.loyalty_redemptions (
    clinic_id,
    loyalty_account_id,
    quote_id,
    reward_id,
    points_spent,
    monetary_discount,
    status,
    created_by
  )
  select
    v_clinic_id,
    account.id,
    quote.id,
    reward.id,
    300,
    30,
    'applied',
    v_actor_id
  from public.customers customer
  join public.loyalty_accounts account
    on account.clinic_id = v_clinic_id
   and account.customer_id = customer.id
  join public.quotes quote
    on quote.clinic_id = v_clinic_id
   and quote.notes = '[SEED TEST] quote-fidelidade'
  join public.loyalty_rewards reward
    on reward.clinic_id = v_clinic_id
   and reward.name = 'Desconto de R$ 30'
  where customer.clinic_id = v_clinic_id
    and customer.document = '27043456790'
    and not exists (
      select 1
      from public.loyalty_redemptions existing
      where existing.clinic_id = v_clinic_id
        and existing.quote_id = quote.id
        and existing.reward_id = reward.id
    );

  raise notice 'Seed de testes aplicada para a clinica % com usuario autor %.', v_clinic_id, v_actor_id;
end;
$$;

commit;
