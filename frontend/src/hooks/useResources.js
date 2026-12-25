import { useEffect, useState } from 'react';

export function useResources(load) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const pending = { data: null, error: '', status: null, loading: true };
  const currentState = state?.load === load && state.attempt === attempt ? state : pending;

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) return load(); })
      .then((data) => { if (active) setState({ load, attempt, data, error: '', status: null, loading: false }); })
      .catch((failure) => {
        if (active) setState({ load, attempt, data: null, error: failure.message || 'Không thể tải dữ liệu. Vui lòng thử lại.',
          status: failure.status ?? null, loading: false });
      });
    return () => { active = false; };
  }, [load, attempt]);

  return {
    data: currentState.data,
    error: currentState.error,
    status: currentState.status,
    loading: currentState.loading,
    retry() {
      setAttempt((value) => value + 1);
    },
    update(updater) {
      setState((current) => current?.load === load && current.attempt === attempt
        ? { ...current, data: updater(current.data) } : current);
    },
  };
}
