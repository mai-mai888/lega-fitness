import { useEffect, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Instagram, Menu, MessageCircle, Sparkles, X } from 'lucide-react';

// Замените значения этого объекта на подтверждённые данные клуба перед публикацией.
const CLUB = {
  name: 'LEGA FITNESS',
  city: 'ВАШ ГОРОД · ВАШ РАЙОН',
  address: 'Адрес клуба уточняется',
  phone: '+7 (000) 000-00-00',
  tel: '+70000000000',
  socials: { vk: '#', max: '#', instagram: '#', whatsapp: '#' },
};

const photo = (id: string, width = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
const heroPhotos = [
  photo('photo-1575052814086-f385e2e2ad1b', 1800),
  photo('photo-1599447421416-3414500d18a5', 1800),
  photo('photo-1518611012118-696072aa579a', 1800),
];
const directions = [
  { name: 'Йога', en: 'YOGA', description: 'Мягкая практика для тела, дыхания и внутреннего баланса.', image: 'photo-1575052814086-f385e2e2ad1b' },
  { name: 'Стретчинг', en: 'STRETCHING', description: 'Больше свободы, гибкости и внимания к своим ощущениям.', image: 'photo-1599447421416-3414500d18a5' },
  { name: 'Пилатес', en: 'PILATES', description: 'Осознанная работа с силой, осанкой и координацией.', image: 'photo-1518611012118-696072aa579a' },
  { name: 'Фитнес', en: 'FITNESS', description: 'Энергичные тренировки в комфортном для тебя темпе.', image: 'photo-1518310383802-640c2de311b2' },
  { name: 'Аэробика', en: 'AEROBICS', description: 'Ритм, музыка и движение, которые поднимают настроение.', image: 'photo-1593811167562-9cef47bfc4d7' },
  { name: 'Танцы', en: 'DANCE', description: 'Позволь себе двигаться свободно и получать удовольствие.', image: 'photo-1504609813442-a8924e83f76e' },
];
const plans = ['Индивидуальные условия', 'Групповые занятия', 'Пробное посещение'];

function Reveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return <div className={`reveal ${className}`} style={{ '--delay': `${delay}ms` } as React.CSSProperties}>{children}</div>;
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [slide, setSlide] = useState(0);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => entry.target.classList.toggle('is-visible', entry.isIntersecting)), { threshold: 0.16, rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
    return () => { window.removeEventListener('scroll', onScroll); observer.disconnect(); };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setSlide((value) => (value + 1) % heroPhotos.length), 5600);
    return () => window.clearInterval(timer);
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const scrollToContact = (direction = '') => {
    setSelected(direction);
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    closeMenu();
  };
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus('Заявка подготовлена. Перед публикацией подключите Telegram, CRM или другую систему отправки.');
  };

  return <>
    <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
      <a className="logo" href="#home" onClick={closeMenu}><span className="logo-mark">L</span><span>LEGA <b>FITNESS</b></span></a>
      <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`}>
        <a href="#home" onClick={closeMenu}>Главная</a><a href="#directions" onClick={closeMenu}>Направления</a><a href="#schedule" onClick={closeMenu}>Расписание</a><a href="#plans" onClick={closeMenu}>Абонементы</a><a href="#about" onClick={closeMenu}>О клубе</a><a href="#contact" onClick={closeMenu}>Контакты</a>
        <button className="mobile-cta" onClick={() => scrollToContact()}>Записаться <ArrowUpRight size={16}/></button>
      </nav>
      <div className="socials" aria-label="Социальные сети"><a className="social-icon" href={CLUB.socials.vk} aria-label="VK">VK</a><a className="social-icon" href={CLUB.socials.max} aria-label="MAX">M</a><a className="social-icon" href={CLUB.socials.instagram} aria-label="Instagram"><Instagram size={15}/></a><a className="social-icon" href={CLUB.socials.whatsapp} aria-label="WhatsApp"><MessageCircle size={15}/></a></div>
      <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Открыть меню">{menuOpen ? <X/> : <Menu/>}</button>
    </header>
    <main>
      <section className="hero" id="home"><div className="hero-slides" aria-hidden="true">{heroPhotos.map((image, index) => <div key={image} className={`hero-slide ${slide === index ? 'active' : ''}`} style={{ backgroundImage: `url(${image})` }}/>)}</div><div className="hero-overlay"/><div className="hero-content"><Reveal><span className="eyebrow light"><i/> WOMEN'S FITNESS STUDIO</span><h1>Сила быть<br/><em>собой</em></h1><p>Пространство, где движение становится<br/>любовью к себе.</p><div className="hero-buttons"><button className="button button-pink" onClick={() => scrollToContact()}>Записаться на тренировку <ArrowUpRight size={17}/></button><a className="button button-line" href="#directions">Наши направления <ArrowDown size={16}/></a></div></Reveal></div><div className="hero-aside"><span>ДВИГАЙСЯ<br/>СВОБОДНО</span></div><div className="hero-bottom"><span>{CLUB.city}</span><div className="slide-dots">{heroPhotos.map((_, index) => <button key={index} className={index === slide ? 'active' : ''} onClick={() => setSlide(index)} aria-label={`Слайд ${index + 1}`}/>)}</div><span>SCROLL TO EXPLORE <ArrowDown size={13}/></span></div></section>
      <section className="intro section" id="about"><Reveal className="section-label">О КЛУБЕ <i/></Reveal><div className="intro-grid"><Reveal><h2>Твоя энергия.<br/>Твой <em>ритм.</em></h2></Reveal><Reveal delay={120}><div className="intro-copy"><p className="lead">LEGA FITNESS — место, где можно быть собой, двигаться в своём темпе и находить новые ощущения.</p><p>Мы создаём женское пространство для заботы о теле, силы и хорошего самочувствия. Выбирай направление, которое подходит тебе сегодня.</p><a className="text-link" href="#directions">УЗНАТЬ БОЛЬШЕ О КЛУБЕ <ArrowRight size={14}/></a></div></Reveal></div><div className="intro-image"><img src={photo('photo-1593811167562-9cef47bfc4d7', 1500)} alt="Девушка занимается в фитнес-студии"/><span>MOVE WITH PURPOSE</span><div className="round-note">FEEL<br/>YOUR<br/><em>POWER</em></div></div></section>
      <section className="benefits"><div className="section benefits-inner"><Reveal className="section-label">ПОЧЕМУ LEGA <i/></Reveal><div className="benefit-grid"><Reveal><h2>Красивое<br/><em>движение</em><br/>каждый день.</h2></Reveal>{['Тренировки для разного уровня подготовки', 'Комфортная атмосфера без сравнений', 'Движение, которое приносит удовольствие'].map((text, index) => <Reveal key={text} delay={index * 100} className="benefit"><div><h3>{text}</h3><p>Внимание к себе, своему телу и ощущениям — на каждом занятии.</p></div><ArrowUpRight size={17}/></Reveal>)}</div></div></section>
      <section className="directions section" id="directions"><Reveal className="section-label">НАПРАВЛЕНИЯ <i/></Reveal><div className="section-heading"><Reveal><h2>Найди своё<br/><em>движение</em></h2></Reveal><Reveal delay={120}><p>Шесть способов почувствовать тело и выбрать то, что подходит именно тебе.</p></Reveal></div><div className="direction-grid">{directions.map((item, index) => <div className="direction-reveal" key={item.name} style={{ '--delay': `${index * 90}ms` } as React.CSSProperties}><button className="direction-card" onClick={() => scrollToContact(item.name)}><img src={photo(item.image, 900)} alt={item.name} loading="lazy"/><span className="card-shade"/><span className="card-content"><small>{item.en}</small><strong>{item.name}</strong><span>{item.description}</span><b>ЗАПИСАТЬСЯ <ArrowUpRight size={14}/></b></span></button></div>)}</div></section>
      <section className="schedule section" id="schedule"><Reveal><div className="section-label">РАСПИСАНИЕ <i/></div><h2>Твой удобный<br/><em>ритм</em></h2><p>Актуальное расписание и доступные форматы занятий уточняйте у клуба.</p><button className="button button-dark" onClick={() => scrollToContact()}>Уточнить расписание <ArrowUpRight size={16}/></button></Reveal><div className="schedule-art"><img src={photo('photo-1599447421416-3414500d18a5', 1100)} alt="Женщина практикует йогу" loading="lazy"/><span>FIND YOUR FLOW</span></div></section>
      <section className="plans section" id="plans"><Reveal className="section-label">АБОНЕМЕНТЫ <i/></Reveal><div className="section-heading"><Reveal><h2>Выбери свой<br/><em>формат</em></h2></Reveal><Reveal delay={120}><p>Условия, цены и доступные абонементы уточняйте у клуба — мы поможем подобрать подходящий вариант.</p></Reveal></div><div className="plan-grid">{plans.map((plan, index) => <Reveal key={plan} delay={index * 100}><article className="plan-card"><span>0{index + 1}</span><h3>{plan}</h3><p>Подробности программы и стоимость предоставим по запросу.</p><button onClick={() => scrollToContact(plan)}>УЗНАТЬ УСЛОВИЯ <ArrowUpRight size={14}/></button></article></Reveal>)}</div></section>
      <section className="quote"><Sparkles size={26}/><Reveal><h2>Тело — это дом.<br/><em>Позаботься о нём.</em></h2><p>Красивое самочувствие начинается с маленького шага.</p></Reveal></section>
      <section className="contact section" id="contact"><Reveal className="section-label">КОНТАКТЫ <i/></Reveal><div className="contact-grid"><Reveal><h2>Давай<br/><em>знакомиться</em></h2><p>Реальные контакты клуба будут добавлены после подтверждения. Пока оставьте заявку — мы подготовим сайт к подключению.</p><div className="contact-details"><span>АДРЕС</span><b>{CLUB.address}</b><span>ТЕЛЕФОН</span><a href={`tel:${CLUB.tel}`}>{CLUB.phone}</a><span>СОЦИАЛЬНЫЕ СЕТИ</span><div className="contact-socials"><a href={CLUB.socials.vk}>VK</a><a href={CLUB.socials.max}>MAX</a><a href={CLUB.socials.instagram}>Instagram</a></div></div></Reveal><Reveal delay={120} className="form-box"><span className="form-kicker">ПЕРВЫЙ ШАГ</span><h3>Оставь<br/><em>контакт</em></h3><form onSubmit={submit}><label htmlFor="name">ТВОЁ ИМЯ</label><input id="name" name="name" placeholder="Как к тебе обращаться?" required/><label htmlFor="phone">ТЕЛЕФОН</label><input id="phone" name="phone" type="tel" placeholder="+7 (___) ___-__-__" required/><label htmlFor="direction">ИНТЕРЕСУЮЩЕЕ НАПРАВЛЕНИЕ</label><select id="direction" value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">Выбрать направление</option>{directions.map((item) => <option key={item.name}>{item.name}</option>)}</select><button className="button button-dark" type="submit">Оставить заявку <ArrowUpRight size={16}/></button>{status && <p className="form-status"><Check size={16}/>{status}</p>}</form></Reveal></div></section>
    </main>
    <footer><div className="footer-top"><a className="logo" href="#home"><span className="logo-mark">L</span><span>LEGA <b>FITNESS</b></span></a><p>Сила быть собой.<br/>Движение с удовольствием.</p><div><span>НАВИГАЦИЯ</span><a href="#directions">Направления</a><a href="#plans">Абонементы</a><a href="#contact">Контакты</a></div><div><span>СВЯЗЬ</span><a href={`tel:${CLUB.tel}`}>{CLUB.phone}</a><a href={CLUB.socials.vk}>ВКонтакте <ArrowUpRight size={13}/></a></div></div><div className="footer-bottom"><span>© 2026 LEGA FITNESS</span><span>КОНЦЕПЦИЯ САЙТА · ДАННЫЕ ТРЕБУЮТ УТОЧНЕНИЯ</span></div></footer>
  </>;
}

export default App;
