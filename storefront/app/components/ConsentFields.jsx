import {Link} from 'react-router';

/**
 * Casillas obligatorias de términos y autorización de datos personales.
 * @param {{errors?: Record<string,string>, values?: Record<string,string>}} props
 */
export function ConsentFields({errors = {}, values = {}}) {
  const box = (name, children) => (
    <div className={`field${errors[name] ? ' field--error' : ''}`}>
      <label className="checkbox" htmlFor={`f-${name}`}>
        <input
          id={`f-${name}`}
          type="checkbox"
          name={name}
          defaultChecked={values[name] === 'on'}
          required
          aria-invalid={errors[name] ? 'true' : undefined}
          aria-describedby={errors[name] ? `err-${name}` : undefined}
        />
        <span>{children}</span>
      </label>
      {errors[name] && (
        <p className="field__error" id={`err-${name}`} role="alert">
          {errors[name]}
        </p>
      )}
    </div>
  );
  return (
    <div className="consent">
      {box(
        'acceptTerms',
        <>
          Acepto los <Link to="/policies/terms-of-service">términos y condiciones</Link>.
        </>,
      )}
      {box(
        'acceptData',
        <>
          Autorizo a Sophia Group S.A.S. (MORIAH) para tratar mis datos personales, incluida mi
          cédula, para procesar y facturar mi pedido, según la{' '}
          <Link to="/policies/privacy-policy">política de tratamiento de datos</Link>.
        </>,
      )}
    </div>
  );
}
