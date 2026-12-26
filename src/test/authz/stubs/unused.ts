// Moduli esterni (jszip, mammoth, pdfjs, paddle, web-push) che i test di
// autorizzazione non devono mai raggiungere: se il codice li usa, il test fallisce.
const boom = () => {
  throw new Error("modulo esterno non disponibile nei test di autorizzazione");
};
const handler: ProxyHandler<object> = { get: () => boom, apply: boom };
const stub = new Proxy(function () {}, handler);
export default stub;
export const resolvePDFJS = boom;
export const Paddle = stub;
export const Environment = { sandbox: "sandbox", production: "production" };
export const setVapidDetails = () => undefined;
export const sendNotification = async () => ({ statusCode: 201 });
export const EventName = {};
