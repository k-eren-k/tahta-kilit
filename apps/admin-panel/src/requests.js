import { showError } from '@tahta/web-kit/toast.js';

export function createAttempt(onSessionEnd) {
  return async function attempt(task) {
    try {
      const result = await task();
      return result === undefined ? true : result;
    } catch (error) {
      if (error.status === 401) onSessionEnd();
      else showError(error);
      return false;
    }
  };
}

export function createLoader({ onSessionEnd, onFailure, onSuccess = () => {} }) {
  return async function load(task) {
    try {
      await task();
      onSuccess();
      return true;
    } catch (error) {
      if (error.status === 401) onSessionEnd();
      else onFailure(error);
      return false;
    }
  };
}
