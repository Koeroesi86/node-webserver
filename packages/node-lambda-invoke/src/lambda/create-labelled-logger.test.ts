import createLabelledLogger from './create-labelled-logger';

describe('createLabelledLogger', () => {
  it('puts the label in brackets in front of what is logged', () => {
    const logger = jest.fn();

    createLabelledLogger(logger, 'api.localhost orders.list')('Invoking lambda', '/var/task/orders.js#list');

    expect(logger).toHaveBeenCalledWith('[api.localhost orders.list]', 'Invoking lambda', '/var/task/orders.js#list');
  });

  it('keeps an error as an argument of its own', () => {
    const logger = jest.fn();
    const error = new Error('failed');

    createLabelledLogger(logger, 'api.localhost')(error);

    expect(logger).toHaveBeenCalledWith('[api.localhost]', error);
  });

  it('is the logger itself without a label', () => {
    const logger = jest.fn();

    expect(createLabelledLogger(logger)).toBe(logger);
  });
});
