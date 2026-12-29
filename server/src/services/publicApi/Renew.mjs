import { FIOSDK, GenericAction } from '@fioprotocol/fiosdk';

import Base from '../Base';
import {
  // createCallWithRetry,
  destructAddress,
  formatChainDomain,
  generateErrorResponse,
  generateSuccessResponse,
} from '../../utils/publicApi.mjs';
import { PUB_API_ERROR_CODES } from '../../constants/pubApiErrorCodes.mjs';
import { Order, OrderItem, Payment, ReferrerProfile } from '../../models/index.mjs';
import { fioApi } from '../../external/fio.mjs';
import { getROE } from '../../external/roe.mjs';
import { CURRENCY_CODES } from '../../constants/fio.mjs';
import { ORDER_USER_TYPES } from '../../constants/order.mjs';
import { HTTP_CODES } from '../../constants/general.mjs';
import { normalizePriceForBitPay } from '../../utils/payment.mjs';
import { getExistUsersByPublicKeyOrCreateNew } from '../../utils/user.mjs';
// import Bitpay from '../../external/payment-processor/bitpay.mjs';
import logger from '../../logger.mjs';
import { normalizeFioHandle, handleTooLongDomainRenewal } from '../../utils/fio.mjs';
export default class Renew extends Base {
  async execute(args) {
    try {
      return await this.processing(args);
    } catch (e) {
      logger.error(e);
      return generateErrorResponse(this.res, {
        error: `Server error. Please try later.`,
        errorCode: PUB_API_ERROR_CODES.SERVER_ERROR,
        statusCode: HTTP_CODES.INTERNAL_SERVER_ERROR,
      });
    }
  }

  async processing({ address, referralCode, publicKey }) {
    const refNotFoundRes = {
      error: 'Referral code not found',
      errorCode: PUB_API_ERROR_CODES.REF_NOT_FOUND,
      statusCode: HTTP_CODES.BAD_REQUEST, // NOT_FOUND, fix server to send proper code
    };

    if (!referralCode) {
      return generateErrorResponse(this.res, refNotFoundRes);
    }

    const refProfile = await ReferrerProfile.findOne({
      where: {
        type: ReferrerProfile.TYPE.REF,
        code: referralCode,
      },
    });

    if (!refProfile) {
      return generateErrorResponse(this.res, refNotFoundRes);
    }

    if (!refProfile.apiAccess) {
      return generateErrorResponse(this.res, {
        error: `Access by api deactivated`,
        errorCode: PUB_API_ERROR_CODES.REF_API_ACCESS_DEACTIVATED,
        statusCode: HTTP_CODES.BAD_REQUEST, // FORBIDDEN, fix server to send proper code
      });
    }

    const normalizedFioHandle = normalizeFioHandle(address);

    const { type, fioAddress, fioDomain } = destructAddress(normalizedFioHandle);

    const addressCantBeRenewedRes = {
      error: `${type} not registered`,
      errorCode: PUB_API_ERROR_CODES.ADDRESS_CANT_BE_RENEWED,
      statusCode: HTTP_CODES.BAD_REQUEST, // NOT_FOUND, fix server to send proper code
    };

    try {
      fioAddress
        ? FIOSDK.isFioAddressValid(normalizedFioHandle)
        : FIOSDK.isFioDomainValid(fioDomain);

      if (fioAddress && !(await fioApi.validateFioAddress(fioAddress, fioDomain))) {
        throw new Error('Invalid FIO Address');
      }
    } catch (e) {
      return generateErrorResponse(this.res, {
        error: `Invalid ${type}`,
        errorCode: PUB_API_ERROR_CODES.INVALID_FIO_NAME,
        statusCode: HTTP_CODES.BAD_REQUEST,
      });
    }

    if (!publicKey) {
      if (type === 'account') {
        try {
          const getPublicAddressResult = await fioApi.getPublicAddressByFioAddress(
            normalizedFioHandle,
          );

          if (getPublicAddressResult && getPublicAddressResult.public_address) {
            publicKey = getPublicAddressResult.public_address;
          } else {
            throw new Error('Public address not found');
          }
        } catch (e) {
          logger.error(e);
          return generateErrorResponse(this.res, addressCantBeRenewedRes);
        }
      } else {
        const domainFromChain = await fioApi
          .getFioDomain(fioDomain)
          .then(formatChainDomain);
        publicKey = await fioApi.getPublicAddressByAccount(domainFromChain.account);
      }
    }

    try {
      FIOSDK.isFioPublicKeyValid(publicKey);
    } catch (e) {
      const err = {
        error: 'Missing public key',
        errorCode: PUB_API_ERROR_CODES.NO_PUBLIC_KEY_SPECIFIED,
        statusCode: HTTP_CODES.BAD_REQUEST,
      };

      if (type === 'account') {
        const domainFromChain = await fioApi
          .getFioDomain(fioDomain)
          .then(formatChainDomain);

        if (
          !domainFromChain ||
          !domainFromChain.account ||
          domainFromChain.account !== 'fio.oracle'
        ) {
          return generateErrorResponse(this.res, err);
        }
      } else {
        return generateErrorResponse(this.res, err);
      }
    }

    const isAccountCouldBeRenewed = await fioApi.isAccountCouldBeRenewed(
      normalizedFioHandle,
    );

    if (!isAccountCouldBeRenewed) {
      return generateErrorResponse(this.res, addressCantBeRenewedRes);
    }

    if (type === 'domain') {
      // Check if renewal would exceed the maximum allowed year (2100)
      const hasTooLongRenewal = await handleTooLongDomainRenewal({
        domainName: fioDomain,
      });

      if (hasTooLongRenewal) {
        return generateErrorResponse(this.res, {
          error:
            'Domain renewal would exceed maximum allowed date. Maximum allowed date is 2100 year.',
          errorCode: PUB_API_ERROR_CODES.DOMAIN_HAS_TOO_LONG_RENEWAL_PERIOD,
          statusCode: HTTP_CODES.BAD_REQUEST,
        });
      }
    }

    const { order, charge } = await Order.sequelize.transaction(async t => {
      const [user] = await getExistUsersByPublicKeyOrCreateNew(
        publicKey,
        referralCode,
        undefined,
        { transaction: t },
      );

      return this.createRenewOrder({
        publicKey,
        refProfileId: refProfile.id,
        address: fioAddress,
        domain: fioDomain,
        userId: user.id,
        transaction: t,
      });
    });

    return generateSuccessResponse(this.res, { accountId: order.id, charge });
  }

  async createRenewOrder({
    publicKey,
    refProfileId,
    address,
    domain,
    userId,
    transaction: t,
  }) {
    const roe = await getROE();
    const prices = await fioApi.getPrices();
    const nativeFio = address ? prices.addBundles : prices.renewDomain;
    const priceUsdc = fioApi.convertFioToUsdc(nativeFio, roe);
    const normalizedPriceUsdc = normalizePriceForBitPay(priceUsdc);

    const order = await Order.create(
      {
        status: Order.STATUS.NEW,
        total: normalizedPriceUsdc,
        roe,
        publicKey,
        refProfileId,
        data: { orderUserType: ORDER_USER_TYPES.PARTNER_API_CLIENT },
        userId,
      },
      { transaction: t },
    );

    order.number = Order.generateNumber(order.id);

    await order.save({ transaction: t });

    const orderItem = await OrderItem.create(
      {
        orderId: order.id,
        address,
        domain,
        action: address
          ? GenericAction.addBundledTransactions
          : GenericAction.renewFioDomain,
        nativeFio: nativeFio.toString(),
        price: normalizedPriceUsdc,
        priceCurrency: CURRENCY_CODES.USDC,
        data: { orderUserType: ORDER_USER_TYPES.PARTNER_API_CLIENT },
      },
      { transaction: t },
    );

    const payment = await Payment.createForOrder(
      order,
      Payment.PROCESSOR.FIO,
      [orderItem],
      { transaction: t },
    );

    // DASH-1447: Bitpay should be skipped for now
    // const charge = await createCallWithRetry(
    //   6,
    //   1000,
    // )(() => Bitpay.getInvoice(payment.externalPaymentId));
    const charge = {
      amount: normalizedPriceUsdc,
      id: 'disabled',
      paymentCodes: {},
      paymentSubtotals: {},
      paymentDisplaySubTotals: {},
    };

    return { order, orderItem, payment, charge };
  }

  static get validationRules() {
    return {
      address: ['required', 'string'],
      referralCode: ['required', 'string'],
      publicKey: ['string', 'fio_public_key'],
    };
  }

  static get paramsSecret() {
    return [];
  }

  static get resultSecret() {
    return ['success'];
  }
}
