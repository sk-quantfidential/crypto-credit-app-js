/**
 * Jest DOM environment on a jsdom version we choose.
 * jest-environment-jsdom pins jsdom 26, whose parse5 7 has GHSA-wp8c-jm64-5g84.
 */

import * as jsdom from 'jsdom'
import abstractEnvironment from '@jest/environment-jsdom-abstract'

const JSDOMEnvironment = abstractEnvironment.default ?? abstractEnvironment

export default class AppJSDOMEnvironment extends JSDOMEnvironment {
  constructor(config, context) {
    super(config, context, jsdom)
  }
}
