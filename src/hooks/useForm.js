import { useState } from 'react';

/**
 * Tiny form helper.
 * rules = { fieldName: [validatorFn, …] } – the first failing validator wins.
 * Validators return an error code ('required', 'email', …) that FormField translates.
 */
export function useForm(initial, rules = {}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});

  const set = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  };

  // Spread into <FormField {...bind('name')} />
  const bind = (name) => ({
    name,
    value: values[name] ?? '',
    error: errors[name],
    onChange: (e) => set(name, e && e.target ? e.target.value : e),
  });

  const validate = () => {
    const next = {};
    Object.entries(rules).forEach(([field, validators]) => {
      for (const check of validators) {
        const code = check(values[field], values);
        if (code) {
          next[field] = code;
          break;
        }
      }
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const reset = (next = initial) => {
    setValues(next);
    setErrors({});
  };

  return { values, errors, set, setErrors, bind, validate, reset };
}
