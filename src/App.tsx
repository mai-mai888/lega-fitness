import { useEffect, useState } from 'react';
import AuthPanel from './components/AuthPanel';
import AdminPanel from './admin/AdminPanel';
import { supabase } from './lib/supabase';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Clock3, Instagram, MapPin, Menu, MessageCircle, Sparkles, X } from 'lucide-react';

// Замените значения этого объекта на подтверждённые данные клуба перед публикацией.
const CLUB = {
  name: 'LEGA FITNESS',
  city: 'ВАШ ГОРОД · ВАШ РАЙОН',
  address: 'Адрес клуба уточняется',
  phone: '+7 (000) 000-00-00',
  tel: '+70000000000',
  socials: { vk: '#contact', max: '#contact', instagram: '#contact', whatsapp: '#contact' },
};

const photo = (id: string, width = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
const heroPhotos = [
  photo('photo-1575052814086-f385e2e2ad1b', 1800),
  photo('photo-1599447421416-3414500d18a5', 1800),
  photo('photo-1518611012118-696072aa579a', 1800),
];
const directions = [
  { name: 'Йога', en: 'YOGA', duration: '60 минут', description: 'Мягкая практика для тела, дыхания и внутреннего баланса.', image: 'photo-1575052814086-f385e2e2ad1b' },
  { name: 'Пилатес', en: 'PILATES', duration: '55 минут', description: 'Осознанная работа с силой, осанкой и координацией.', image: 'photo-1518611012118-696072aa579a' },
  { name: 'Растяжка', en: 'STRETCHING', duration: '50 минут', description: 'Больше свободы, гибкости и внимания к своим ощущениям.', image: 'photo-1599447421416-3414500d18a5' },
  { name: 'Силовая тренировка', en: 'STRENGTH', duration: '55 минут', description: 'Постепенная работа с силой и выносливостью в комфортном темпе.', image: 'photo-1517836357463-d25dfeac3438' },
  { name: 'Функциональный тренинг', en: 'FUNCTIONAL', duration: '45 минут', description: 'Динамичный комплекс для движения, баланса и общего тонуса.', image: 'photo-1518611012118-696072aa579a' },
];
const demoSchedule = [
  { day: 'Понедельник', short: 'ПН', time: '09:00', direction: 'Йога', coach: 'Имя тренера уточняется' },
  { day: 'Понедельник', short: 'ПН', time: '18:30', direction: 'Пилатес', coach: 'Имя тренера уточняется' },
  { day: 'Вторник', short: 'ВТ', time: '10:00', direction: 'Растяжка', coach: 'Имя тренера уточняется' },
  { day: 'Среда', short: 'СР', time: '18:00', direction: 'Силовая тренировка', coach: 'Имя тренера уточняется' },
  { day: 'Четверг', short: 'ЧТ', time: '09:30', direction: 'Функциональный тренинг', coach: 'Имя тренера уточняется' },
  { day: 'Пятница', short: 'ПТ', time: '17:30', direction: 'Йога', coach: 'Имя тренера уточняется' },
  { day: 'Суббота', short: 'СБ', time: '11:00', direction: 'Пилатес', coach: 'Имя тренера уточняется' },
];
const plans = [
  { name: 'Первый шаг', price: 'Цена уточняется', duration: 'Пробное посещение', features: ['Одно групповое занятие', 'Подбор направления', 'Запись по предварительной заявке'] },
  { name: 'Свободный ритм', price: 'Цена уточняется', duration: 'Абонемент на месяц', features: ['Групповые занятия', 'Расписание по записи', 'Условия посещения уточняются'], featured: true },
  { name: 'Личный формат', price: 'Цена уточняется', duration: 'Индивидуальные занятия', features: ['Персональный формат', 'Согласование времени', 'Стоимость зависит от условий клуба'] },
];

function Reveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return <div className={`reveal ${className}`} style={{ '--delay': `${delay}ms` } as React.CSSProperties}>{children}</div>;
}

function App() {
  return window.location.pathname.startsWith('/admin') ? <AdminPanel/> : <PublicSite/>;
}

function PublicSite() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [slide, setSlide] = useState(0);
  const [selected, setSelected] = useState('');
  const [selectedDirectionId, setSelectedDirectionId] = useState('');
  const [status, setStatus] = useState('');
  const [formError, setFormError] = useState('');
  const [publicDirections, setPublicDirections] = useState<Array<{ id?: string; name: string; en: string; duration: string; description: string; image: string }>>(directions);
  const [publicSchedule, setPublicSchedule] = useState(demoSchedule);
  const [publicPlans, setPublicPlans] = useState(plans);
  const [heroContent, setHeroContent] = useState<{heading?:string;description?:string;button?:string;image?:string}>({});
  const submissionsEnabled = false;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => entry.target.classList.toggle('is-visible', entry.isIntersecting)), { threshold: 0.16, rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
    return () => { window.removeEventListener('scroll', onScroll); observer.disconnect(); };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      const [d,s,p,settings] = await Promise.all([
        supabase.from('directions').select('id,name,description,duration_minutes,image_path,sort_order').eq('is_published',true).order('sort_order'),
        supabase.from('schedule').select('direction_name,coach_name,starts_at,duration_minutes').eq('is_published',true).gte('starts_at',new Date().toISOString()).order('starts_at').limit(30),
        supabase.from('pricing').select('name,description,price_amount,currency,duration_label,features,sort_order').eq('is_published',true).order('sort_order'),
        supabase.from('site_settings').select('value').eq('key','hero').eq('is_public',true).maybeSingle(),
      ]);
      if (cancelled) return;
      if (d.data?.length) setPublicDirections(d.data.map(x=>({...x,en:x.name.toUpperCase(),duration:x.duration_minutes?`${x.duration_minutes} минут`:'Продолжительность уточняется',image:x.image_path?supabase!.storage.from('direction-images').getPublicUrl(x.image_path).data.publicUrl:'photo-1575052814086-f385e2e2ad1b'})));
      if (s.data?.length) setPublicSchedule(s.data.map(x=>{const date=new Date(x.starts_at);return{day:new Intl.DateTimeFormat('ru-RU',{weekday:'long'}).format(date),short:new Intl.DateTimeFormat('ru-RU',{weekday:'short'}).format(date).toUpperCase(),time:new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'}).format(date),direction:x.direction_name,coach:x.coach_name}}));
      if (p.data?.length) setPublicPlans(p.data.map(x=>({name:x.name,price:x.price_amount==null?'Цена уточняется':`${x.price_amount} ${x.currency}`,duration:x.duration_label,features:x.features??[]})));
      if(settings.data?.value) setHeroContent(settings.data.value);
    })();
    return()=>{cancelled=true};
  },[]);

  useEffect(() => {
    const timer = window.setInterval(() => setSlide((value) => (value + 1) % heroPhotos.length), 5600);
    return () => window.clearInterval(timer);
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const scrollToContact = (direction = '') => {
    setSelected(direction);
    setStatus('');
    setFormError('');
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    closeMenu();
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const phone = form.elements.namedItem('phone') as HTMLInputElement;
    const phoneDigits = phone.value.replace(/\D/g, '');
    phone.setCustomValidity(phoneDigits.length < 10 || phoneDigits.length > 15 ? 'Введите номер, содержащий от 10 до 15 цифр.' : '');
    if (!form.checkValidity()) {
      setFormError('Проверь обязательные поля и укажи корректный номер телефона.');
      form.reportValidity();
      return;
    }
    setFormError('');
    setStatus('');
    if (!submissionsEnabled) {
      setFormError('Отправка заявок пока отключена. Пожалуйста, не вводите реальные персональные данные.');
      return;
    }
    if (!supabase) { setFormError('Сервис записи временно недоступен.'); return; }
    try {
      const values = new FormData(form);
      const { data, error } = await supabase.functions.invoke('submit-application', {
        body: {
          name: String(values.get('name') ?? '').trim(),
          phone: phone.value.trim(),
          direction_id: selectedDirectionId,
          direction_name: String(values.get('direction_name') ?? '').trim(),
          preferred_contact_time: String(values.get('preferred_contact_time') ?? ''),
          consent_given: values.get('consent_given') === 'on',
        },
      });
      if (error || !data?.ok) throw error ?? new Error('Не удалось сохранить заявку.');
      setStatus('Заявка сохранена. Мы свяжемся с вами в выбранное время.');
      form.reset(); setSelected(''); setSelectedDirectionId('');
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Не удалось отправить заявку. Попробуйте позже.');
    }
  };

  const selectDirection = (direction: string, directionId = '') => {
    setSelected(direction);
    setSelectedDirectionId(directionId || publicDirections.find(item => item.name === direction)?.id || '');
    setStatus('');
    setFormError('');
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    closeMenu();
  };

  if (window.location.pathname.startsWith('/admin')) return <AdminPanel/>;

  return <>
    <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
      <a className="logo" href="#home" onClick={closeMenu}><span className="logo-mark">L</span><span>LEGA <b>FITNESS</b></span></a>
      <nav id="primary-navigation" className={`main-nav ${menuOpen ? 'is-open' : ''}`}>
        <a href="#home" onClick={closeMenu}>Главная</a><a href="#directions" onClick={closeMenu}>Направления</a><a href="#schedule" onClick={closeMenu}>Расписание</a><a href="#plans" onClick={closeMenu}>Абонементы</a><a href="#about" onClick={closeMenu}>О клубе</a><a href="#contact" onClick={closeMenu}>Контакты</a><a href="#account" onClick={closeMenu}>Аккаунт</a>
        <button className="mobile-cta" onClick={() => scrollToContact()}>Записаться <ArrowUpRight size={16}/></button>
      </nav>
      <div className="socials" aria-label="Социальные сети"><a className="social-icon" href={CLUB.socials.vk} aria-label="VK">VK</a><a className="social-icon" href={CLUB.socials.max} aria-label="MAX">M</a><a className="social-icon" href={CLUB.socials.instagram} aria-label="Instagram"><Instagram size={15}/></a><a className="social-icon" href={CLUB.socials.whatsapp} aria-label="WhatsApp"><MessageCircle size={15}/></a></div>
      <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'} aria-expanded={menuOpen} aria-controls="primary-navigation">{menuOpen ? <X/> : <Menu/>}</button>
    </header>
    <main>
      <section className="hero" id="home"><div className="hero-slides" aria-hidden="true">{heroPhotos.map((image, index) => <div key={image} className={`hero-slide ${slide === index ? 'active' : ''}`} style={{ backgroundImage: `url(${index === 0 && heroContent.image ? heroContent.image : image})` }}/>)}</div><div className="hero-overlay"/><div className="hero-content"><Reveal><span className="eyebrow light"><i/> WOMEN'S FITNESS STUDIO</span><h1>{heroContent.heading||'Сила быть собой'}</h1><p>{heroContent.description||'Пространство, где движение становится любовью к себе.'}</p><div className="hero-buttons"><button className="button button-pink" onClick={() => scrollToContact()}>{heroContent.button||'Записаться на тренировку'} <ArrowUpRight size={17}/></button><a className="button button-line" href="#directions" onClick={closeMenu}>Наши направления <ArrowDown size={16}/></a></div></Reveal></div><div className="hero-aside"><span>ДВИГАЙСЯ<br/>СВОБОДНО</span></div><div className="hero-bottom"><span>{CLUB.city}</span><div className="slide-dots">{heroPhotos.map((_, index) => <button key={index} className={index === slide ? 'active' : ''} onClick={() => setSlide(index)} aria-label={`Слайд ${index + 1}`}/>)}</div><span>SCROLL TO EXPLORE <ArrowDown size={13}/></span></div></section>
      <section className="intro section" id="about"><Reveal className="section-label">О КЛУБЕ <i/></Reveal><div className="intro-grid"><Reveal><h2>Твоя энергия.<br/>Твой <em>ритм.</em></h2></Reveal><Reveal delay={120}><div className="intro-copy"><p className="lead">LEGA FITNESS — место, где можно быть собой, двигаться в своём темпе и находить новые ощущения.</p><p>Мы создаём женское пространство для заботы о теле, силы и хорошего самочувствия. Выбирай направление, которое подходит тебе сегодня.</p><a className="text-link" href="#directions">УЗНАТЬ БОЛЬШЕ О КЛУБЕ <ArrowRight size={14}/></a></div></Reveal></div><div className="intro-image"><img src={photo('photo-1593811167562-9cef47bfc4d7', 1500)} alt="Девушка занимается в фитнес-студии"/><span>MOVE WITH PURPOSE</span><div className="round-note">FEEL<br/>YOUR<br/><em>POWER</em></div></div></section>
      <section className="benefits"><div className="section benefits-inner"><Reveal className="section-label">ПОЧЕМУ LEGA <i/></Reveal><div className="benefit-grid"><Reveal><h2>Красивое<br/><em>движение</em><br/>каждый день.</h2></Reveal>{['Тренировки для разного уровня подготовки', 'Комфортная атмосфера без сравнений', 'Движение, которое приносит удовольствие'].map((text, index) => <Reveal key={text} delay={index * 100} className="benefit"><div><h3>{text}</h3><p>Внимание к себе, своему телу и ощущениям — на каждом занятии.</p></div><ArrowUpRight size={17}/></Reveal>)}</div></div></section>
      <section className="directions section" id="directions"><Reveal className="section-label">НАПРАВЛЕНИЯ <i/></Reveal><div className="section-heading"><Reveal><h2>Найди своё<br/><em>движение</em></h2></Reveal><Reveal delay={120}><p>Демонстрационные примеры направлений — состав реальных услуг клуба необходимо подтвердить.</p></Reveal></div><div className="direction-grid">{publicDirections.map((item, index) => <Reveal className="direction-reveal" key={item.name} delay={index * 80}><article className="direction-card"><img src={item.image.startsWith('http')?item.image:photo(item.image,900)} alt={`Фото направления ${item.name}`} loading="lazy"/><span className="card-shade"/><div className="card-content"><small>{item.en}</small><strong>{item.name}</strong><span>{item.description}</span><span className="direction-duration"><Clock3 size={14}/>{item.duration}</span><button className="card-book" onClick={() => selectDirection(item.name, item.id ?? '')}>ЗАПИСАТЬСЯ <ArrowUpRight size={14}/></button></div></article></Reveal>)}</div><p className="demo-note">Направления и продолжительность занятий показаны для примера и могут не соответствовать услугам клуба.</p></section>
      <section className="schedule section" id="schedule"><Reveal className="schedule-heading"><div className="section-label">РАСПИСАНИЕ <i/></div><h2>Твой удобный<br/><em>ритм</em></h2><p>Пример недельного расписания. Дни, время и тренеры необходимо заменить подтверждёнными данными клуба.</p><span className="demo-badge">ДЕМОНСТРАЦИОННЫЕ ДАННЫЕ</span><button className="button button-dark" onClick={() => scrollToContact()}>Уточнить и записаться <ArrowUpRight size={16}/></button></Reveal><div className="schedule-list" aria-label="Демонстрационное расписание занятий">{publicSchedule.map((item) => <article className="schedule-row" key={`${item.day}-${item.time}`}><span className="schedule-day"><b>{item.short}</b><span>{item.day}</span></span><strong className="schedule-time">{item.time}</strong><span className="schedule-class"><b>{item.direction}</b><small>{item.coach}</small></span><button className="schedule-book" onClick={() => selectDirection(item.direction)}>Записаться <ArrowUpRight size={15}/></button></article>)}</div></section>
      <section className="plans section" id="plans"><Reveal className="section-label">ЦЕНЫ И АБОНЕМЕНТЫ <i/></Reveal><div className="section-heading"><Reveal><h2>Выбери свой<br/><em>формат</em></h2></Reveal><Reveal delay={120}><p>Тарифы ниже — только демонстрационный макет. Реальные цены и условия предоставит клуб после подтверждения.</p></Reveal></div><div className="plans-disclaimer"><strong>ДЕМО-ЦЕНЫ НЕ ЯВЛЯЮТСЯ ОФЕРТОЙ</strong><span>Все стоимости, сроки и включённые услуги необходимо заменить официальными данными LEGA FITNESS.</span></div><div className="plan-grid">{publicPlans.map((plan, index) => <Reveal key={plan.name} delay={index * 100}><article className={`plan-card ${plan.featured ? 'is-featured' : ''}`}><span className="plan-number">0{index + 1} / ДЕМО-ТАРИФ</span><h3>{plan.name}</h3><strong className="plan-price">{plan.price}</strong><span className="plan-duration">{plan.duration}</span><ul>{plan.features.map((feature) => <li key={feature}><Check size={15}/>{feature}</li>)}</ul><button onClick={() => scrollToContact()}>Уточнить формат <ArrowUpRight size={14}/></button></article></Reveal>)}</div></section>
      <section className="quote"><Sparkles size={26}/><Reveal><h2>Тело — это дом.<br/><em>Позаботься о нём.</em></h2><p>Красивое самочувствие начинается с маленького шага.</p></Reveal></section>
      <section className="contact section" id="contact"><Reveal className="section-label">КОНТАКТЫ <i/></Reveal><div className="contact-grid"><Reveal><h2>Давай<br/><em>знакомиться</em></h2><p>Заполни демонстрационную форму, чтобы увидеть интерфейс записи. Контакты и адрес клуба появятся после подтверждения.</p><div className="contact-details"><span>АДРЕС</span><b>{CLUB.address}</b><span>ТЕЛЕФОН</span><a href={`tel:${CLUB.tel}`}>{CLUB.phone}</a><span>СВЯЗЬ</span><b>Телефон, мессенджеры и социальные ссылки уточняются.</b></div><div className="contact-actions"><a className="button button-dark" href={`tel:${CLUB.tel}`}><MessageCircle size={16}/>Позвонить в клуб</a><span>Контакт пока демонстрационный</span></div><div className="map-placeholder"><MapPin size={22}/><strong>Карта появится после подтверждения адреса</strong><span>Реальное местоположение не указано</span></div></Reveal><Reveal delay={120} className="form-box"><span className="form-kicker">ЗАПИСЬ НА ТРЕНИРОВКУ</span><h3>Оставь<br/><em>контакт</em></h3><p className="form-intro">Отправка заявок временно недоступна. Не вводите реальные имя и телефон: форма пока используется только как демонстрация интерфейса.</p><form noValidate onSubmit={submit}><label htmlFor="name">ТВОЁ ИМЯ</label><input id="name" name="name" placeholder="Как к тебе обращаться?" autoComplete="name" minLength={2} maxLength={60} required disabled={!submissionsEnabled}/><label htmlFor="phone">ТЕЛЕФОН</label><input id="phone" name="phone" type="tel" placeholder="+7 (___) ___-__-__" autoComplete="tel" pattern="[+0-9() -]{10,20}" title="Введите телефон цифрами, можно использовать +, пробелы, скобки и дефисы (от 10 до 20 символов)" required disabled={!submissionsEnabled}/><label htmlFor="direction">ИНТЕРЕСУЮЩЕЕ НАПРАВЛЕНИЕ</label><select id="direction" name="direction_name" value={selected} disabled={!submissionsEnabled} onChange={(event) => { const direction = publicDirections.find(item => item.name === event.target.value); setSelected(event.target.value); setSelectedDirectionId(direction?.id ?? ''); setStatus(''); }} required><option value="">Выбрать направление</option>{publicDirections.map((item) => <option key={item.name}>{item.name}</option>)}</select><label htmlFor="callback">УДОБНОЕ ВРЕМЯ ДЛЯ СВЯЗИ</label><select id="callback" name="preferred_contact_time" defaultValue="" required disabled={!submissionsEnabled}><option value="" disabled>Выбрать время</option><option>Утром · 09:00–12:00</option><option>Днём · 12:00–17:00</option><option>Вечером · 17:00–21:00</option><option>Любое удобное время</option></select><label className="consent-check"><input name="consent_given" type="checkbox" required disabled={!submissionsEnabled}/><span>Поле согласия будет включено после утверждения условий обработки данных. <a href="#privacy">Подробнее о демо-режиме</a></span></label>{formError && <p className="form-error" role="alert">{formError}</p>}<button className="button button-dark" type="submit" disabled={!submissionsEnabled}>Проверить форму <ArrowUpRight size={16}/></button>{status && <p className="form-status" role="status"><Check size={16}/>{status}</p>}<small className="form-privacy">Приём заявок выключен. Эта форма не отправляет и не сохраняет данные.</small></form></Reveal></div></section>
      <AuthPanel/>
      <section id="privacy" className="privacy-notice section" aria-labelledby="privacy-title"><Reveal className="section-label">ВАЖНАЯ ИНФОРМАЦИЯ <i/></Reveal><h2 id="privacy-title">Демо-режим<br/><em>без сбора данных</em></h2><p>Этот демонстрационный сайт не принимает заявки и не регистрирует аккаунты. Не вводите сюда настоящие имя, телефон, email или пароль. До запуска сбора данных владелец проекта должен разместить утверждённое уведомление об обработке персональных данных и указать ответственного оператора.</p><p>На рабочем сайте форму нельзя включать, пока пользователь не может ознакомиться с утверждёнными условиями и дать отдельное информированное согласие.</p></section>
    </main>
    <footer><div className="footer-top"><a className="logo" href="#home"><span className="logo-mark">L</span><span>LEGA <b>FITNESS</b></span></a><p>Сила быть собой.<br/>Движение с удовольствием.</p><div><span>НАВИГАЦИЯ</span><a href="#directions">Направления</a><a href="#plans">Абонементы</a><a href="#contact">Контакты</a></div><div><span>СВЯЗЬ</span><a href={`tel:${CLUB.tel}`}>{CLUB.phone}</a><a href={CLUB.socials.vk}>ВКонтакте <ArrowUpRight size={13}/></a></div></div><div className="footer-bottom"><span>© 2026 LEGA FITNESS</span><span>КОНЦЕПЦИЯ САЙТА · ДАННЫЕ ТРЕБУЮТ УТОЧНЕНИЯ</span></div></footer>
  </>;
}

export default App;
