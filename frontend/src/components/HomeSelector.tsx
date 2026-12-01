import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHouse } from '@fortawesome/free-solid-svg-icons';
import { useId } from 'react';

import { useHomes } from '../context/HomeContext';

/** Selector del hogar activo; solo se muestra si el usuario tiene varios hogares. */
export function HomeSelector() {
  const id = useId();
  const { homes, activeHomeId, selectHome } = useHomes();
  if (homes.length < 2) return null;
  return (
    <div className="home-selector">
      <FontAwesomeIcon icon={faHouse} aria-hidden="true" />
      <label htmlFor={id} className="sr-only">Hogar activo</label>
      <select id={id} value={activeHomeId ?? ''} onChange={(event) => selectHome(Number(event.target.value))}>
        {homes.map((home) => <option key={home.id} value={home.id}>{home.name}</option>)}
      </select>
    </div>
  );
}
