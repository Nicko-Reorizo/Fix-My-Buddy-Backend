import { getMessages, sendMessage } from '../services/bookingMessageService.js';

function conversation(req, role) {
  return {
    bookingId: req.params.id,
    channel: req.params.channel,
    userId: req.user.id,
    role,
  };
}

export const bookingMessageController = {
  list(role) {
    return async (req, res, next) => {
      try {
        const messages = await getMessages(conversation(req, role));
        return res.json({ messages });
      } catch (error) { return next(error); }
    };
  },
  create(role) {
    return async (req, res, next) => {
      try {
        const { body, clientId } = req.body || {};
        const message = await sendMessage(conversation(req, role), body, clientId);
        return res.status(201).json({ message });
      } catch (error) { return next(error); }
    };
  },
};
