import React from 'react';
import { render, unmountComponentAtNode } from 'react-dom';
import { act, Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import UsernamePassword from './UsernamePassword';

jest.mock('../PageTitle/PageTitle', () => (): null => null);
jest.mock('./components/MetamaskLogin', () => ({
  MetamaskLogin: (): null => null,
}));
jest.mock('../../hooks/useMetaMaskProvider', () => ({
  useMetaMaskProvider: (): null => null,
}));

const CHALLENGE = {
  code: '',
  name: 'ChallengeError',
  challengeId: 'challenge-1',
  challengeUri: 'https://login.test/captcha/1',
};

let container: HTMLDivElement;
let onSubmit: ReturnType<typeof jest.fn>;
let resetLoginFailure: ReturnType<typeof jest.fn>;
let setError: ReturnType<typeof jest.fn>;

const renderForm = (edgeLoginFailure: unknown) =>
  act(() => {
    render(
      <MemoryRouter>
        <UsernamePassword
          {...(({
            onSubmit,
            onClose: jest.fn(),
            edgeAuthLoading: false,
            loginFailure: {},
            edgeLoginFailure,
            isForgotPass: false,
            toggleForgotPass: jest.fn(),
            title: 'Sign In',
            initialValues: { email: 'a@example.com', password: 'password' },
            resetLoginFailure,
            setAlternativeLoginErrorToParentsComponent: setError,
          } as unknown) as React.ComponentProps<typeof UsernamePassword>)}
        />
      </MemoryRouter>,
      container,
    );
  });

const loadIframe = () =>
  act(() => {
    Simulate.load(container.querySelector('iframe'));
  });

// The form submits after an async validation
const sendResult = (captchaResult: string) =>
  act(async () => {
    window.dispatchEvent(
      new MessageEvent('message', { data: { captchaResult } }),
    );
  });

const wait = () =>
  act(() => {
    jest.advanceTimersByTime(10000);
  });

const expectFailure = () => {
  expect(resetLoginFailure).toHaveBeenCalledTimes(1);
  expect(setError).toHaveBeenCalledWith(expect.stringMatching(/captcha/));
  expect(onSubmit).not.toHaveBeenCalled();
};

beforeEach(() => {
  jest.useFakeTimers();
  onSubmit = jest.fn();
  resetLoginFailure = jest.fn();
  setError = jest.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  renderForm(CHALLENGE);
});

afterEach(() => {
  act(() => {
    unmountComponentAtNode(container);
  });
  container.remove();
  jest.useRealTimers();
});

describe('UsernamePassword captcha', () => {
  it('keeps the captcha open while the user solves it', () => {
    loadIframe();
    wait();

    expect(container.querySelector('iframe')).not.toBeNull();
    expect(resetLoginFailure).not.toHaveBeenCalled();
  });

  it('submits the form after a success', async () => {
    loadIframe();
    loadIframe();
    await sendResult('success');
    wait();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(resetLoginFailure).not.toHaveBeenCalled();
  });

  it('ignores the load of the result page after a success', async () => {
    loadIframe();
    await sendResult('success');
    loadIframe();
    wait();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(resetLoginFailure).not.toHaveBeenCalled();
  });

  it('returns to the form after a failure message', async () => {
    loadIframe();
    await sendResult('failure');

    expectFailure();
  });

  it('returns to the form when the result page sends no success', () => {
    loadIframe();
    loadIframe();
    wait();

    expectFailure();
  });

  it('shows the form without a captcha after the failure is reset', () => {
    renderForm({});

    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('input[name="email"]')).not.toBeNull();
  });
});
