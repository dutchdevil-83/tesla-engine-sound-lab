import { COMMISSIONING_FIELDS, SPEAKER_COLUMNS } from './progress';
import type { Progress } from './types';

const speakers = ['Front left tweeter', 'Front right tweeter', 'Front left mid', 'Front right mid',
  'Front woofer', 'Passenger woofer', 'Rear left', 'Rear right', 'Subwoofer'];

export function CommissioningRecord({ progress, save }: { progress: Progress; save: (p: Progress) => void }) {
  const updateRow = (speaker: string, index: number, value: string) => {
    const row = progress.speakerMatrix[speaker]?.slice() ?? Array<string>(SPEAKER_COLUMNS.length).fill('');
    row[index] = value;
    save({ ...progress, speakerMatrix: { ...progress.speakerMatrix, [speaker]: row } });
  };
  return <>
    <section className="panel"><h3>Speaker-to-channel matrix</h3>
      <p>Vul meetwaarden met eenheid en bewijsreferentie in. Lege velden wachten op meting.</p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Luidsprekermatrix, horizontaal schuifbaar">
        <table><thead><tr><th>Speaker/driver</th>{SPEAKER_COLUMNS.map(col => <th key={col}>{col}</th>)}</tr></thead>
          <tbody>{speakers.map(speaker => <tr key={speaker}><th scope="row">{speaker}</th>
            {SPEAKER_COLUMNS.map((col, i) => <td key={col}><input aria-label={speaker + ' ' + col}
              placeholder="Meten" value={progress.speakerMatrix[speaker]?.[i] ?? ''}
              onChange={e => updateRow(speaker, i, e.target.value)}/></td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
    <section className="panel"><h3>Meetrapport en herstelgegevens</h3>
      <p>Bewaar de originele bestanden bij de installatie. Noteer hier de versie, meetdatum en archiefreferentie.</p>
      <div className="bom-fields">{COMMISSIONING_FIELDS.map(field => <label key={field}>{field}
        <input value={progress.commissioning[field] ?? ''} onChange={e => save({ ...progress,
          commissioning: { ...progress.commissioning, [field]: e.target.value } })}/>
      </label>)}</div>
    </section></>;
}
