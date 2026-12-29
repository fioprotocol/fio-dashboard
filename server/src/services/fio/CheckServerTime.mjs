import superagent from 'superagent';

import Base from '../Base';
import { FioApiUrl } from '../../models';

import { MINUTE_MS, SECOND_MS } from '../../config/constants';
import logger from '../../logger';

const REQUEST_TIMEOUT_MS = 30 * SECOND_MS;

export default class CheckServerTime extends Base {
  static get validationRules() {
    return {
      fioApiUrls: [
        'required',
        {
          or: ['string', { list_of: 'string' }],
        },
      ],
    };
  }
  async execute({ fioApiUrls }) {
    // Normalize fioApiUrls to always be an array
    const urlsArray = Array.isArray(fioApiUrls) ? fioApiUrls : [fioApiUrls];
    // Call only the API nodes that we serve to the client
    const knownUrls = new Set(
      (await FioApiUrl.findAll({ attributes: ['url'], where: { url: urlsArray } })).map(
        ({ url }) => url,
      ),
    );
    const checkedUrls = [];
    const checkUrl = async (apiUrl, index) => {
      try {
        const response = await superagent
          .get(`${apiUrl}chain/get_info`)
          .timeout({ response: REQUEST_TIMEOUT_MS, deadline: REQUEST_TIMEOUT_MS });

        const { head_block_time } = response.body;

        if (new Date().getTime() - new Date(head_block_time + 'Z').getTime() < MINUTE_MS)
          checkedUrls[index] = apiUrl;
      } catch (err) {
        logger.error(err.message);
      }
    };
    await Promise.allSettled(
      urlsArray.filter(url => knownUrls.has(url)).map((url, i) => checkUrl(url, i)),
    );

    return {
      data: checkedUrls.filter(Boolean),
    };
  }

  static get paramsSecret() {
    return [];
  }

  static get resultSecret() {
    return [];
  }
}
