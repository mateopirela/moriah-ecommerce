import {useState} from 'react';
import {TAX_REGIMES} from '~/data/billing';

/**
 * Datos de la factura: tipo de documento y número; con NIT, además razón social y
 * régimen. El número viaja en `numberName` (`cedula` en la tienda, `taxId` en Negocios).
 * @param {{errors?: Record<string,string>, values?: Record<string,string>,
 *   numberName?: string, defaultType?: 'CC'|'NIT', flotante?: boolean}} props
 */
export function BillingFields({
  errors = {},
  values = {},
  numberName = 'cedula',
  defaultType = 'CC',
  flotante = false,
}) {
  const [docType, setDocType] = useState(values.docType ?? defaultType);
  const nit = docType === 'NIT';
  const cls = (name, extra = '') =>
    `field${flotante ? ` field--flotante${extra}` : ''}${errors[name] ? ' field--error' : ''}`;
  const error = (name) =>
    errors[name] ? (
      <p className="field__error" id={`err-${name}`} role="alert">
        {errors[name]}
      </p>
    ) : null;

  return (
    <>
      <div className="field-row">
        <div className={cls('docType', ' field--select')}>
          <label htmlFor="f-docType">Factura a nombre de</label>
          <select id="f-docType" name="docType" value={docType} onChange={(e) => setDocType(e.target.value)}>
            <option value="CC">Persona (cédula)</option>
            <option value="NIT">Empresa o negocio (NIT)</option>
          </select>
        </div>
        <div className={cls(numberName)}>
          <label htmlFor={`f-${numberName}`}>{nit ? 'NIT' : 'Número de cédula'}</label>
          <input
            id={`f-${numberName}`}
            name={numberName}
            defaultValue={values[numberName] ?? ''}
            placeholder={flotante ? ' ' : undefined}
            inputMode="numeric"
            autoComplete="off"
            maxLength={15}
            required
            aria-invalid={errors[numberName] ? 'true' : undefined}
          />
          {error(numberName)}
        </div>
      </div>
      {nit && (
        <div className="field-row">
          <div className={cls('razonSocial')}>
            <label htmlFor="f-razonSocial">Razón social (como está en el RUT)</label>
            <input
              id="f-razonSocial"
              name="razonSocial"
              defaultValue={values.razonSocial ?? ''}
              placeholder={flotante ? ' ' : undefined}
              autoComplete="organization"
              maxLength={100}
              required
              aria-invalid={errors.razonSocial ? 'true' : undefined}
            />
            {error('razonSocial')}
          </div>
          <div className={cls('taxRegime', ' field--select')}>
            <label htmlFor="f-taxRegime">Régimen tributario</label>
            <select id="f-taxRegime" name="taxRegime" defaultValue={values.taxRegime ?? ''} required>
              <option value="" disabled>
                Selecciona…
              </option>
              {TAX_REGIMES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            {error('taxRegime')}
          </div>
        </div>
      )}
    </>
  );
}
