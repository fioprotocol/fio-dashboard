import { GenericAction } from '@fioprotocol/fiosdk';

const isSame = (value, expected) =>
  !!value && value.toLowerCase() === expected.toLowerCase();

/**
 * Check if a history action belongs to the FIO name or domain of an order item
 */
const isOrderItemAction = ({ act, action, fioName, domain }) => {
  const data = act.data || {};

  switch (action) {
    case GenericAction.registerFioAddress:
    case GenericAction.registerFioDomainAddress:
    case GenericAction.addBundledTransactions:
      return isSame(data.fio_address, fioName);
    case GenericAction.registerFioDomain:
    case GenericAction.renewFioDomain:
      return isSame(data.fio_domain, domain);
    default:
      return false;
  }
};

/**
 * Keep only history actions of the order item, so that other transactions
 * of the same account need no database check and no log line
 */
export const filterOrderItemActions = ({
  historyActions,
  action,
  fioName,
  domain,
  excludeTxIds = [],
}) =>
  historyActions.filter(
    ({ act, trx_id }) =>
      !excludeTxIds.includes(trx_id) &&
      isOrderItemAction({ act, action, fioName, domain }),
  );
