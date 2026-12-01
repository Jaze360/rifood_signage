'use client';

import { useState } from 'react';

const weekdays = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
const newGroup = () => ({ name: '', screens: [] });
const newSchedule = () => ({ playlist: '', screens: [], days: [0, 1, 2, 3, 4, 5, 6], start: '11:00', end: '15:00' });

function Checks({ label, options, selected, onChange }) {
  return <fieldset className="planning-checks">
    <legend>{label}</legend>
    {options.map(([id, name]) => <label key={id}>
      <input type="checkbox" checked={selected.includes(id)} onChange={event => onChange(event.target.checked
        ? [...selected, id] : selected.filter(value => value !== id))} /> {name}
    </label>)}
  </fieldset>;
}

function PlaylistSelect({ options, value, onChange }) {
  return <label>Playlist<select required value={value} onChange={event => onChange(event.target.value)}>
    <option value="">Kies een playlist</option>
    {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
  </select></label>;
}

export default function ScreenPlanning({ data, busy, save }) {
  const [group, setGroup] = useState(newGroup);
  const [groupId, setGroupId] = useState('pi');
  const [groupPlaylist, setGroupPlaylist] = useState('');
  const [rule, setRule] = useState(newSchedule);
  const screenOptions = data.devices.map(({ id }) => [id, id]);
  const chosenGroup = data.groups.find(item => item.id === groupId);

  return <div className="planning-grid">
    <section className="panel">
      <h2>Schermgroepen</h2>
      <form onSubmit={event => {
        event.preventDefault();
        void save({ action: 'publish-group', id: groupId, playlist: groupPlaylist }, 'Gepubliceerd op ' + chosenGroup.name + '.');
      }}>
        <label>Schermgroep<select value={groupId} onChange={event => setGroupId(event.target.value)}>
          {data.groups.map(item => <option value={item.id} key={item.id}>{item.name} · {item.screens.join(', ')}</option>)}
        </select></label>
        <PlaylistSelect options={data.playlists} value={groupPlaylist} onChange={setGroupPlaylist} />
        <p className="muted">Vervangt de standaardpublicatie van de gekozen schermen.</p>
        <button disabled={busy || !chosenGroup || !groupPlaylist}>Publiceer op schermgroep</button>
      </form>
      <details>
        <summary>Eigen schermgroepen beheren</summary>
        <label>Groep bewerken<select value={group.id || ''} onChange={event => setGroup(data.groups.find(item => item.id === event.target.value) || newGroup())}>
          <option value="">Nieuwe schermgroep</option>
          {data.groups.filter(item => !['pi', 'wyse'].includes(item.id)).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select></label>
        <form onSubmit={event => {
          event.preventDefault();
          void save({ ...group, action: 'group' }, 'Schermgroep opgeslagen.', () => setGroup(newGroup()));
        }}>
          <label>Naam<input required maxLength={100} value={group.name} onChange={event => setGroup({ ...group, name: event.target.value })} /></label>
          <Checks label="Schermen" options={screenOptions} selected={group.screens} onChange={screens => setGroup({ ...group, screens })} />
          <div className="actions">
            <button disabled={busy || !group.screens.length}>Groep opslaan</button>
            {group.id && <button type="button" className="secondary" disabled={busy} onClick={() => void save(
              { action: 'delete-group', id: group.id }, 'Schermgroep verwijderd.', () => { setGroup(newGroup()); setGroupId('pi'); }
            )}>Groep verwijderen</button>}
          </div>
        </form>
      </details>
    </section>
    <section className="panel">
      <h2>Afspeelschema’s</h2>
      <p className="muted">Tijden in Europe/Brussels. Buiten een schema speelt de standaardpublicatie.</p>
      <label>Schema bewerken<select value={rule.id || ''} onChange={event => setRule(data.schedules.find(item => item.id === event.target.value) || newSchedule())}>
        <option value="">Nieuw schema</option>
        {data.schedules.map(item => <option value={item.id} key={item.id}>
          {item.playlistName} · {item.days.map(day => weekdays[day]).join(', ')} · {item.start}–{item.end} · {item.screens.join(', ')}
        </option>)}
      </select></label>
      <form onSubmit={event => {
        event.preventDefault();
        void save({ ...rule, action: 'schedule' }, 'Afspeelschema opgeslagen.', () => setRule(newSchedule()));
      }}>
        <PlaylistSelect options={data.playlists} value={rule.playlist} onChange={playlist => setRule({ ...rule, playlist })} />
        <Checks label="Schermen" options={screenOptions} selected={rule.screens} onChange={screens => setRule({ ...rule, screens })} />
        <Checks label="Startdagen" options={weekdays.map((day, index) => [index, day])} selected={rule.days} onChange={days => setRule({ ...rule, days })} />
        <div className="row">
          <label>Van<input type="time" required value={rule.start} onChange={event => setRule({ ...rule, start: event.target.value })} /></label>
          <label>Tot<input type="time" required value={rule.end} onChange={event => setRule({ ...rule, end: event.target.value })} /></label>
        </div>
        <p className="muted">Een eindtijd vóór de starttijd loopt door tot de volgende dag. Sla het schema opnieuw op om playlistwijzigingen te publiceren.</p>
        <div className="actions">
          <button disabled={busy || !rule.screens.length || !rule.days.length}>Schema opslaan en activeren</button>
          {rule.id && <button type="button" className="secondary" disabled={busy} onClick={() => void save(
            { action: 'delete-schedule', id: rule.id }, 'Afspeelschema verwijderd.', () => setRule(newSchedule())
          )}>Schema verwijderen</button>}
        </div>
      </form>
    </section>
  </div>;
}
