import { PhoneScreenButton, usePhoneViewport } from './phone-screen';
import { GameDashboard, LibraryNavigation } from './dashboard';
import { GameDetails, GamePage } from './game-page';
import { Link, useRoute } from './routes';
import { library as personalLibrary, useLibrary } from './library-store';
import { gameCatalog, type CatalogGame } from './catalog';
import { useCatalog } from './use-catalog';
import { RecoveryControls, WorldControls } from './world-controls';
import { RoundRuntime } from './round-runtime';
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import QRCode from 'qrcode';
import { ArcadeButton, Eyebrow, Modal, Panel, StatusNotice, TextInput, ToggleRow, usePhoneOrientation } from '../../../packages/party-ui/src/index';
import { MAX_ROOM_PLAYERS } from '../../../packages/party-contract/src/index';
import type { RosterPlayer } from '../../../packages/party-contract/src/protocol';
import { PartySession } from '../../../packages/party-client/src/session';
import { MusicBus } from '../../../packages/party-client/src/music';
import { clients, type LoadedClient } from './registry';
import { setXrQuality, xrQuality } from '../../../packages/party-xr/src/quality';
import { headsetWait, isHeadsetSeat } from '../../../packages/party-xr/src/seats';
import { GameArt, gameLooks, xrCover } from './art';
import { KartArt } from './dashboard-art';
import '../../../packages/party-ui/src/style.css';
const session = new PartySession({ deferConnection: true });
const music = new MusicBus();
/** Last name typed on this device, so a player who closed the browser can rejoin their seat by name. */
const NAME_KEY = 'party.player.name';
/** Rosters above this leave the narrow rail for a wall of names beside the game. */
const CROWD = 10;
const listNames = (list: RosterPlayer[]) => list.length > 3 ? `${list.slice(0, 2).map(item => item.name).join(', ')} and ${list.length - 2} more` : list.map(item => item.name).join(', ');
class GameBoundary extends Component<{ children: ReactNode; onFailure(): void }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.error ? <StatusNotice tone="error">The game view could not render. The host can return to the picker and retry.</StatusNotice> : this.props.children; }
}
function XrGraphics() {
  const [low, setLow] = useState(() => xrQuality() === 'low');
  return <div><ToggleRow label="Use lighter 3D graphics" checked={low} onChange={value => {
    setXrQuality(value ? 'low' : 'balanced');
    setLow(value);
  }}/><small className="kp-muted">For XR games on this device. Takes effect when the next game loads.</small></div>;
}

function App() {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const { room, identity, snapshot } = state;
  const query = useRef(new URLSearchParams(location.search));
  const standInInvite = query.current.has('join') && query.current.get('standIn') === '1' && !query.current.has('display');
  const [name, setName] = useState(() => {
    if (standInInvite) return 'Glasses';
    try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; }
  });
  const curated = useCatalog(), myLibrary = useLibrary();
  const [joinOpen, setJoinOpen] = useState(false);
  const [pendingGame, setPendingGame] = useState<string | null>(null);
  const [code, setCode] = useState(query.current.get('join') ?? query.current.get('display') ?? '');
  const [module, setModule] = useState<LoadedClient | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<any>({});
  const [network, setNetwork] = useState<{ urls: string[]; secureUrls?: string[]; host?: 'hosted' | 'local' }>({ urls: [] });
  const { urls: addresses, host: hostKind } = network;
  const [address, setAddress] = useState('');
  const [stopped, setStopped] = useState<'idle' | 'stopping' | 'stopped' | 'failed'>('idle');
  const [qr, setQr] = useState('');
  const [confirm, setConfirm] = useState<'picker' | 'abort' | 'close' | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deviceSettingsOpen, setDeviceSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('party.sound.muted') === 'true'; } catch { return false; } });
  const [retryLoad, setRetryLoad] = useState(0);
  const [detailsGame, setDetailsGame] = useState<string | null>(null);
  const route = useRoute();
  const game = state.games.find(item => item.id === room?.gameId);
  const inGameTitle = room && ['playing', 'preparing', 'results'].includes(room.phase) && game ? game.title : '';
  const isHost = !!identity && identity.clientId === room?.hostId;
  const player = room?.players.find(item => item.id === identity?.playerId);
  const role = identity?.playerId ? 'controller' as const : 'display' as const;
  const settingsKey = JSON.stringify(room?.settings ?? {});
  const joinUrl = address && addresses.includes(address) && room ? `${address}/?join=${room.code}` : '';
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      try {
        const response = await fetch('/api/addresses');
        if (!response.ok) throw new Error('Address discovery failed');
        const data = await response.json() as typeof network;
        if (cancelled) return;
        setNetwork(data);
        setAddress(current => data.urls.includes(current) ? current : data.urls[0] ?? '');
      } catch {
        if (!cancelled) setNetwork(previous => ({ ...previous, urls: [], secureUrls: [] }));
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);
  useEffect(() => { let cancelled = false; setQr(''); if (joinUrl) QRCode.toDataURL(joinUrl, { width: 720, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#05071a', light: '#fff6e5' } }).then(value => { if (!cancelled) setQr(value); }).catch(() => { if (!cancelled) setQr(''); }); return () => { cancelled = true; }; }, [joinUrl]);
  useEffect(() => { setDraft(JSON.parse(settingsKey)); }, [settingsKey]);
  useEffect(() => { setLoadError(null); }, [room?.roundId]);
  useEffect(() => {
    let cancelled = false;
    setModule(null); setLoadError(null); setDeviceSettingsOpen(false);
    if (room?.gameId) { const loader = clients[room.gameId]; if (!loader) setLoadError('This game is unavailable in this browser build. Refresh the page.'); else loader().then(value => { if (!cancelled) setModule(value); }).catch(() => { if (!cancelled) setLoadError('Game files could not load. Check the connection and retry.'); }); }
    return () => { cancelled = true; music.stop(); };
  }, [room?.gameId, retryLoad]);
  // An immersive XR session can blur or hide its 2D page while the headset is in use: party-xr announces it and held input keeps flowing.
  useEffect(() => {
    const neutral = () => { if (session.immersive) return; session.releaseInput(); queueMicrotask(session.releaseInput); };
    const hidden = () => { if (document.hidden) neutral(); };
    const immersive = (event: Event) => {
      const state = (event as CustomEvent).detail;
      session.immersive = state?.active === true;
      if (state?.visible === false) session.flushInput();
    };
    window.addEventListener('blur', neutral);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('party-immersive', immersive);
    return () => {
      window.removeEventListener('blur', neutral);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('party-immersive', immersive);
      session.immersive = false;
    };
  }, []);
  useEffect(() => {
    music.setMuted(muted);
    try { localStorage.setItem('party.sound.muted', String(muted)); } catch {}
    window.dispatchEvent(new CustomEvent('party-sound', { detail: { muted } }));
    if (muted) return;
    const unlock = () => { void music.enable().catch(() => {}); };
    window.addEventListener('pointerdown', unlock, { once: true }); window.addEventListener('keydown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, [muted]);
  const connected = state.connection === 'connected';
  const canJoin = connected || state.connection === 'idle' || state.connection === 'closed';

  useEffect(() => { if (pendingGame && isHost && room?.phase === 'picker' && connected) { session.send('game.select', { gameId: pendingGame, settings: {}, play: true }); setPendingGame(null); } }, [pendingGame, isHost, room?.phase, connected]);
  const playFromLibrary = (item: CatalogGame) => { if (item.launch === 'unavailable') return; if (item.launch === 'external') { if (item.playUrl) { personalLibrary.touch(item.id); window.open(item.playUrl, '_blank', 'noopener,noreferrer'); } return; } personalLibrary.touch(item.id); setDetailsGame(null); if (room) session.send('game.select', { gameId: item.id, settings: {} }); else { setPendingGame(item.id); session.join('room.create', {}); } };
  useEffect(() => { if (room) setJoinOpen(false); }, [room?.id]);
  useEffect(() => { if (state.error) setPendingGame(null); }, [state.error]);
  const catalog = room ? gameCatalog(state.games) : curated.sources.flatMap(source => source.games);
  const manifestFor = (id: string) => (room ? state.games : curated.games).find(item => item.id === id);
  const savedGame = route.view === 'game' ? myLibrary.games.find(item => item.id === route.id) : undefined;
  const routeGame = route.view === 'game' ? catalog.find(item => item.id === route.id) ?? (savedGame && { ...savedGame, launch: 'unavailable' as const }) : undefined;
  useEffect(() => { if (!room && !query.current.has('join') && !query.current.has('display')) document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }); }, [route, routeGame?.id, room?.id]);
  useEffect(() => { document.title = inGameTitle ? `${inGameTitle} · PartyPlay` : routeGame ? `${routeGame.title} · PartyPlay` : `PartyPlay · ${route.view === 'discover' ? 'Discover' : 'My Library'}`; }, [inGameTitle, routeGame?.title, route.view]);
  useEffect(() => { if (room?.phase === 'playing' && room.gameId) personalLibrary.touch(room.gameId); }, [room?.phase, room?.gameId]);
  useEffect(() => { if (!room || room.phase !== 'picker') setDetailsGame(null); }, [room?.phase, room?.id]);
  const seats = room?.players ?? [], entrants = seats.filter(item => !item.standby), standby = seats.length - entrants.length;
  const lineup = entrants.filter(item => item.ready), waiting = entrants.filter(item => !item.ready), away = seats.filter(item => !item.connected).length;
  // More people than the game seats: the Ready players fill the round and everyone else watches it.
  const over = !!game && entrants.length > game.players.max, roundFull = !!game && lineup.length >= game.players.max, crowd = seats.length > CROWD;
  const glassesWait = game?.xrHeadset ? headsetWait(seats) : '';
  const readyReason = !game ? 'Choose a game.' : !room ? '' : glassesWait ? glassesWait : over ? lineup.length < game.players.min ? `${game.title} seats ${game.players.max}. The first ${game.players.max} to tap Ready play; everyone else watches.` : player && !player.ready ? 'Tap Ready, or choose Watch only, to start without yourself.' : '' : entrants.length < game.players.min ? `${game.title} needs ${game.players.min}–${game.players.max} players.` : waiting.some(item => !item.connected) ? 'Wait for disconnected players or remove their seats.' : waiting.length ? `Waiting for ${listNames(waiting)} to tap Ready.` : '';
  const roster = room && <ul className={`kp-roster ${crowd ? 'kp-roster-wall' : ''}`}>{seats.map(item => { const remove = () => session.send('room.remove', { playerId: item.id }); return <li key={item.id} data-state={item.connected ? item.ready ? 'ready' : 'here' : 'away'}><strong style={{ color: item.color }}>{item.name}</strong>{item.id === identity?.playerId && ' · You'}<div>{item.connected ? item.ready ? '✓ Ready' : item.standby ? 'Watching' : 'Connected' : crowd ? 'Away' : 'Disconnected'}</div>{isHost && !item.connected && ['picker','lobby','results'].includes(room.phase) && (crowd ? <button className="kp-text-button" aria-label={`Remove ${item.name}`} onClick={remove}>Remove</button> : <ArcadeButton size="sm" tone="ghost" onClick={remove}>Remove {item.name}</ArcadeButton>)}</li>; })}</ul>;
  const people = (open = false) => room && <details className="kp-player-details" open={open}><summary>Who's here · {seats.length} {standby ? 'in room' : 'players'}{room.phase === 'lobby' && ` · ${lineup.length} ready`}{!!away && ` · ${away} away`}</summary>{roster}</details>;
  const renderFailure = (error?: unknown) => { session.releaseInput(); setLoadError(error instanceof Error ? error.message : 'The game could not render.'); if (room?.roundId && ['preparing','playing'].includes(room.phase)) session.send('round.failed', { roundId: room.roundId }); };
  const loadingNotice = loadError && <StatusNotice tone="error"><span>{loadError} If this page is out of date, refresh to reconnect to your seat.</span><span className="kp-row"><ArcadeButton size="sm" onClick={() => setRetryLoad(value => value + 1)}>Retry loading</ArcadeButton><ArcadeButton size="sm" tone="sky" onClick={() => location.reload()}>Refresh and reconnect</ArcadeButton></span></StatusNotice>;
  const deepJoin = query.current.has('join') || query.current.has('display');
  const inGame = room && ['playing', 'preparing', 'results'].includes(room.phase);
  const phone = !!identity?.playerId && !isHost;
  // A host racing on their own phone needs the full-screen button as much as a joined phone does.
  const handheld = usePhoneOrientation().phone, handheldPlayer = phone || (!!identity?.playerId && handheld);
  usePhoneViewport(phone && !!module?.immersivePhone);
  const joinForm = <form className="kp-join-form" onSubmit={event => { event.preventDefault(); try { if (!standInInvite) localStorage.setItem(NAME_KEY, name.trim()); } catch { /* Storage unavailable. */ } session.join('room.join', { code: code.toUpperCase(), name: name.trim(), role: query.current.has('display') ? 'display' : 'controller' }); }}>
    <label>Room code<TextInput value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} required /></label>
    {!query.current.has('display') && <label>{standInInvite ? 'Device name' : 'Your name'}<TextInput value={name} maxLength={16} autoComplete="nickname" autoFocus={deepJoin} onChange={event => setName(event.target.value)} required /></label>}
    <ArcadeButton size="lg" tone="sky" disabled={!canJoin || code.length !== 6 || (!query.current.has('display') && !name.trim())}>{query.current.has('display') ? 'Join as display' : 'Join the room'}</ArcadeButton>
  </form>;
  // The host returns the HTTP and HTTPS addresses in the same order. Keep the glasses on the network chosen for the QR code.
  const xrJoin = game?.xrHeadset ? { secureUrl: network.secureUrls?.[addresses.indexOf(address)], localHost: hostKind === 'local' } : undefined;
  const offerStandIn = isHost && game?.xrHeadset && room?.phase === 'lobby' && seats.length < MAX_ROOM_PLAYERS && !seats.some(isHeadsetSeat);
  const roomRail = room && !phone && <aside className="kp-room-rail"><Panel className="kp-join-rail"><Eyebrow>{game?.xrHeadset && !joinUrl ? 'Room code' : 'Phones, scan to join'}</Eyebrow>{qr && <img className="kp-qr" src={qr} alt="Scan to join this room" />}<div className="kp-code kp-numeral">{room.code}</div>{joinUrl ? <a className="kp-join-address" href={joinUrl}>{address.replace(/^https?:\/\//, '')}</a> : game?.xrHeadset ? <p className="kp-muted">No phone link available. See Connection help to play over Wi-Fi.</p> : <StatusNotice tone="error">No network invite address. To join from phones, start the server with HOST=0.0.0.0 or set PUBLIC_ORIGIN to its reachable address.</StatusNotice>}
    {offerStandIn && <a className="kp-btn kp-btn-sm kp-btn-sky kp-standin-link" href={`?join=${room.code}&standIn=1`} target="_blank" rel="noopener noreferrer" onClick={event => {
      if (event.button || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
      // A background tab can stop drawing before the first scene is ready.
      event.preventDefault();
      window.open(event.currentTarget.href, '_blank', 'popup,noopener,noreferrer,width=960,height=720');
    }}><span>Open stand-in setup</span></a>}
    <button className="kp-text-button" onClick={() => setHelpOpen(true)}>Connection help</button></Panel><Panel className="kp-seat-rail"><div className="kp-rail-heading"><h2>Your people</h2><span>{game?.xrHeadset ? `${seats.length} in room` : `${seats.length}/${MAX_ROOM_PLAYERS}`}</span></div>{!crowd && roster}{!seats.length && <div className="kp-empty-seats"><span aria-hidden="true">＋ ＋ ＋</span><p>Your people go here.<br/>Scan to join, or choose a solo game.</p></div>}</Panel></aside>;
  const hostActions = isHost && <>{game && <ArcadeButton size="sm" tone="ghost" onClick={() => { setMenuOpen(false); setConfirm(inGame && room.phase !== 'results' ? 'abort' : 'picker'); }}>{inGame && room.phase !== 'results' ? 'End round' : 'Back to picker'}</ArcadeButton>}<ArcadeButton size="sm" tone="ghost" onClick={() => { setMenuOpen(false); setConfirm('close'); }}>Close room</ArcadeButton></>;
  const seatName = player?.name ?? name;
  const phoneName = game?.xrHeadset ? <span className="kp-seat-name" title={seatName}>{seatName}</span> : seatName;
  return <main data-xr={game?.xrHeadset} className={`kp-shell ${inGame ? 'kp-shell-playing' : ''} ${phone ? 'kp-shell-phone' : ''} ${phone && module?.immersivePhone ? 'kp-shell-immersive' : ''}`}><header className="kp-header">{room ? <div className="kp-header-brand"><span className="kp-brand-mark" aria-hidden="true">✦</span><span className="kp-display">{inGame && game ? game.title : 'PartyPlay'}</span></div> : <Link route={{ view: 'home' }} className="kp-header-brand kp-header-brand-link" aria-label="PartyPlay home" onClick={event => { if (deepJoin) { event.preventDefault(); location.assign('/'); } }}><span className="kp-brand-mark" aria-hidden="true">✦</span><span className="kp-display">PartyPlay</span></Link>}<div className="kp-header-actions">{room && <span className="kp-session-pill">{phone ? phoneName : isHost ? '' : 'Watching'} <b className="kp-numeral">{room.code}</b></span>}{handheldPlayer && !!module?.immersivePhone && <PhoneScreenButton code={room?.code}/>}<ArcadeButton size="sm" tone="ghost" aria-haspopup="dialog" aria-expanded={deviceSettingsOpen} onClick={() => { session.releaseInput(); setDeviceSettingsOpen(true); }}>Settings</ArcadeButton>{isHost && inGame && <ArcadeButton size="sm" tone="ghost" onClick={() => setMenuOpen(true)}>Room menu</ArcadeButton>}</div></header>
    {room && identity && module?.AudioView && <module.AudioView key={room.gameId} phase={room.phase} roundId={room.roundId} publicView={snapshot?.roundId === room.roundId && ['playing', 'results'].includes(room.phase) ? snapshot?.publicView ?? null : null} connected={connected} viewRole={role} isHost={isHost} serverNowMs={session.serverNowMs}/>}
    {state.error && <StatusNotice tone="error">{state.error}</StatusNotice>}{room?.notice && <StatusNotice>{room.notice}</StatusNotice>}{room && !room.hostConnected && <StatusNotice>The host disconnected. This room stays open for two minutes while they reconnect.</StatusNotice>}
    {!room || !identity ? deepJoin ? <Panel className="kp-quick-join">{standInInvite ? <><Eyebrow>Stand-in headset</Eyebrow><h1>Try the glasses here.</h1><p>Keep this window and the TV visible. Join here, then choose Stand-in headset to use the mouse or touchscreen.</p></> : <><Eyebrow>Your phone is your controller</Eyebrow><h1>You're invited.</h1><p>Enter your name. The fun is on the big screen.</p></>}{joinForm}<button className="kp-text-button" onClick={() => setHelpOpen(true)}>Trouble joining?</button></Panel> : <><LibraryNavigation view={route.view}/>{route.view === 'game' ? <GamePage id={route.id} game={routeGame} loading={curated.loading} all={catalog} manifest={manifestFor(route.id)} onPlay={playFromLibrary} canPlay={canJoin && !pendingGame} onJoin={() => { setJoinOpen(true); }} origin={address || location.origin}/> : <GameDashboard key={route.view} view={route.view} games={catalog} sources={curated.sources} loading={curated.loading} onPlay={playFromLibrary} canPlay={canJoin && !pendingGame} actions={<><ArcadeButton size="sm" tone="ghost" onClick={() => setJoinOpen(true)}>Join with a code</ArcadeButton>{route.view === 'discover' && <button className="kp-text-button" onClick={() => void curated.refresh()}>Refresh sources</button>}</>}/>}{curated.error && <StatusNotice tone="error">{curated.error} <button className="kp-text-button" onClick={() => void curated.refresh()}>Retry</button></StatusNotice>}{pendingGame && <StatusNotice>Opening your game room…</StatusNotice>}<button className="kp-text-button" onClick={() => setHelpOpen(true)}>Setup & connection help</button></> : <>
      {!inGame ? <div className={`kp-room-layout ${phone ? 'kp-room-layout-phone' : ''}`}>{roomRail}<section className="kp-room-main">
        {room.phase === 'picker' && <>{phone && <p className="kp-waiting-copy">You're in, {player?.name ?? name}. The host picks the game. Keep this page open for your controls.</p>}{crowd && !phone && people()}<GameDashboard games={catalog} onPlay={playFromLibrary} onOpen={item => setDetailsGame(item.id)} canPlay={isHost && connected} inRoom/></>}
        {game && room.phase === 'lobby' && <GameBoundary key={`${game.id}:lobby`} onFailure={renderFailure}>{!(phone && module?.LobbyView) && <div className="kp-lobby-title">{game.id === 'kart-party' ? <KartArt/> : <GameArt id={game.id}/>}<div><Eyebrow>{game.xrHeadset ? `One headset · up to ${game.players.max - 1} phones` : `${game.players.min}–${game.players.max} players · ${game.orientation.controller} phones`}</Eyebrow><h1>{game.title}</h1><p>{gameLooks[game.id]?.verb ?? game.description}</p></div></div>}{loadingNotice}{player?.standby && !game.xrHeadset && <StatusNotice>{roundFull ? 'All spots are taken. This device is watching.' : 'This device is watching. Tap Ready to join as a player.'}</StatusNotice>}{!module && !loadError && <StatusNotice>Loading {game.title}…</StatusNotice>}{module && <>{(isHost || player && !module.LobbyView) && <div className="kp-lobby-launch">{player && !isHost && !module.LobbyView && <><p>{player.ready ? 'You’re ready. Watch the shared screen.' : roundFull ? `All ${game.players.max} spots are taken. You’ll watch this round.` : `Ready, ${player.name}?`}</p><ArcadeButton size="xl" tone={player.ready ? 'ghost' : 'lime'} disabled={!connected || roundFull && !player.ready} onClick={() => session.send('room.ready', { ready: !player.ready, lobbyId: room.lobbyId })}>{player.ready ? 'Not ready' : roundFull ? 'Round is full' : 'Ready to play'}</ArcadeButton></>}{isHost && <>{game.supportsSolo && <ArcadeButton size="sm" tone="ghost" disabled={!connected} onClick={() => session.send('room.play', { play: !player })}>{player ? 'Watch only' : 'Play on this device'}</ArcadeButton>}<div><Eyebrow>{over ? `${lineup.length}/${game.players.max} spots taken` : `${lineup.length}/${entrants.length} ready`}{!over && standby > 0 && ` · ${standby} watching`}</Eyebrow><p>{readyReason || (over ? `${listNames(lineup)} ${lineup.length === 1 ? 'plays' : 'play'} this round. ${seats.length - lineup.length} watch.` : 'Everyone is ready. Let’s play.')}</p></div><ArcadeButton size="lg" disabled={!!readyReason || !connected} onClick={() => session.send('round.start')}>Start game</ArcadeButton></>}</div>}{crowd && !phone && people(!game.xrHeadset)}<>{module.LobbyView && <module.LobbyView key={room.lobbyId} maxPlayers={game.players.max} cover={xrCover(game.id)} xrJoin={xrJoin} roomId={room.id} lobbyId={room.lobbyId!} players={game.xrHeadset ? seats : seats.filter(seat => !seat.standby || seat.id === identity.playerId)} playerId={identity.playerId} isHost={isHost} settings={room.settings} connected={connected} error={state.error} onChoice={payload => { session.send('lobby.choice', { lobbyId: room.lobbyId, payload }); }} onReady={ready => { session.send('room.ready', { ready, lobbyId: room.lobbyId }); }}/>}</>{!(phone && module.LobbyView) && (module.LobbyView ? <details className="kp-player-details"><summary>How to play</summary><module.InstructionsView role={role}/></details> : <Panel className="kp-instructions-panel"><module.InstructionsView role={role}/></Panel>)}{isHost && game.sessionControls?.includes('save') && <RecoveryControls key={game.id} session={session} gameId={game.id} connected={connected} canRestore={!readyReason}/> }{phone && !module.LobbyView && people()}</>}</GameBoundary>}
      </section></div> : game && <GameBoundary key={`${game.id}:${room.roundId}:${room.phase === 'results'}`} onFailure={renderFailure}>
        {loadingNotice}{!module && !loadError && <StatusNotice>Loading {game.title}…</StatusNotice>}
        {module && <RoundRuntime key={retryLoad} module={module} room={room} snapshot={snapshot} playerId={identity.playerId} isHost={isHost} connected={connected} game={game} session={session} onError={renderFailure} onDispose={() => music.stop()}/>}
      </GameBoundary>}
      {isHost && !inGame && <footer className="kp-room-footer"><span className="kp-muted">One room. Keep your seat between games.</span><div className="kp-row">{hostActions}</div></footer>}
    </>}
    {state.connection === 'closed' && <ArcadeButton tone="ghost" onClick={() => location.reload()}>Open a new session</ArcadeButton>}
    {detailsGame && room && catalog.some(item => item.id === detailsGame) && <Modal title="Game details" wide onClose={() => setDetailsGame(null)}><GameDetails game={catalog.find(item => item.id === detailsGame)!} all={catalog} manifest={manifestFor(detailsGame)} inRoom canPlay={isHost && connected} onPlay={playFromLibrary} onOpen={item => setDetailsGame(item.id)} origin={address || location.origin}/></Modal>}
    {joinOpen && <Modal title="Join your people" onClose={() => setJoinOpen(false)}>{joinForm}</Modal>}
    {helpOpen && <Modal title="Get everyone connected" onClose={() => setHelpOpen(false)}><p>Open PartyPlay on a laptop or TV everyone can see. Pick a game, then have players scan the room’s QR code or enter its code on their phones.</p>{addresses.length > 1 && <label>Choose network address<select value={address} onChange={event => setAddress(event.target.value)}>{addresses.map(url => <option key={url}>{url}</option>)}</select></label>}{joinUrl && <p><a href={joinUrl}>{joinUrl}</a></p>}{game?.xrHeadset ? <>
      <p>Join from the glasses using the secure link in the lobby. Whoever joins as the glasses wears them for the whole game. Everyone else joins by phone. Use the same Wi-Fi.</p>
      {!joinUrl && <p>There’s no phone link yet. Check the TV’s Wi-Fi connection. If you run the server yourself, listen on the local network or set <code>PUBLIC_ORIGIN</code> to a reachable address.</p>}
      <p>Trying it on one computer? Before anyone takes the glasses seat, choose <b>Open stand-in setup</b> on the TV. Join in the new window and select <b>Stand-in headset</b>. Keep both windows visible and start on the TV. If a tab opens, drag it into its own window.</p>
    </> : <><p>Use the same site address on every device. A local network address needs the same Wi-Fi; a public link works over the internet. Remote players still need to see the shared display, for example through a screen-sharing call.</p><p className="kp-muted">Kart Party, Blockwild and Kitchen Rush can also be played alone on this device.</p></>}{hostKind === 'local' && <section className="kp-local-host" aria-label="Local host">{['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? <><Eyebrow>Running on this computer</Eyebrow><p>PartyPlay is hosted by this computer. World saves stay in its PartyPlay data folder, not on the internet.</p></> : <><Eyebrow>Hosted on a computer on this network</Eyebrow><p>This room runs on the computer that opened PartyPlay.app, not on the internet. World saves stay in that computer’s PartyPlay data folder.</p></>}{['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? stopped === 'stopped' ? <StatusNotice tone="success">PartyPlay stopped. Close this window; open the app again to host another night.</StatusNotice> : <ArcadeButton size="sm" tone="coral" disabled={stopped === 'stopping'} onClick={() => { setStopped('stopping'); fetch('/api/local/stop', { method: 'POST' }).then(response => setStopped(response.ok ? 'stopped' : 'failed')).catch(() => setStopped('failed')); }}>{stopped === 'stopping' ? 'Stopping…' : 'Stop hosting on this computer'}</ArcadeButton> : <p className="kp-muted">Only the hosting computer can stop PartyPlay: from its browser, or with Stop PartyPlay in the downloaded folder.</p>}{stopped === 'failed' && <StatusNotice tone="error">PartyPlay could not be stopped from here. Use Stop PartyPlay in the downloaded folder.</StatusNotice>}</section>}</Modal>}
    {deviceSettingsOpen && <Modal title={game ? `${game.title} settings` : 'PartyPlay settings'} onClose={() => setDeviceSettingsOpen(false)}><ToggleRow label="Sound" checked={!muted} onChange={enabled => { if (enabled) void music.enable().then(() => setMuted(false)).catch(() => setLoadError('Sound could not start. Try enabling sound again.')); else { music.setMuted(true); setMuted(true); } }}/>{game?.xrHeadset && <XrGraphics/>}{identity?.playerId && module?.DeviceSettingsView && <module.DeviceSettingsView key={room?.gameId} onClose={() => setDeviceSettingsOpen(false)}/>}{isHost && room?.phase === 'lobby' && module && <ArcadeButton tone="sky" onClick={() => { setDeviceSettingsOpen(false); setSettingsOpen(true); }}>Game rules</ArcadeButton>}</Modal>}
    {settingsOpen && module && <Modal title={`${game?.title} rules`} wide={module.settingsWide} onClose={() => setSettingsOpen(false)}><module.SettingsView settings={draft} onChange={setDraft} disabled={!isHost || !connected}/><ArcadeButton tone="sky" onClick={() => { session.send('game.select', { gameId: game!.id, settings: draft }); setSettingsOpen(false); }}>Apply settings</ArcadeButton></Modal>}
    {menuOpen && <Modal title="Room controls" onClose={() => setMenuOpen(false)}><div className="kp-row">{hostActions}</div>{isHost && game && room && <WorldControls key={room.roundId} session={session} game={game} room={room} onFinish={() => setMenuOpen(false)} />}</Modal>}
    {confirm && <Modal title={confirm === 'close' ? 'Close this room?' : confirm === 'abort' ? 'End this round?' : 'Return to the game picker?'} onClose={() => setConfirm(null)}><p>{confirm === 'close' ? 'Everyone will be disconnected and will need to join a new room.' : 'Current round progress will end. Everyone keeps their seat and connection.'}</p><ArcadeButton tone="coral" onClick={() => { session.send(confirm === 'close' ? 'room.close' : confirm === 'abort' ? 'round.abort' : 'room.returnToPicker', confirm === 'abort' ? { roundId: room?.roundId } : {}); setConfirm(null); }}>Confirm</ArcadeButton></Modal>}
  </main>;

}
createRoot(document.getElementById('root')!).render(<App />);
window.addEventListener('pagehide', () => { session.dispose(); music.dispose(); });
// Back/forward cache restores a disposed session. Boot again to resume the saved seat and audio.
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
