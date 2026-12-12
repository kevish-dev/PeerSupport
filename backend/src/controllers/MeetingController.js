import MeetingService from '../services/MeetingService.js';

class MeetingController {
  async status(req, res, next) {
    try {
      const { id: userId } = req.user;
      const { bookingId } = req.params;
      const result = req.query.summary === '1'
        ? await MeetingService.getState(userId, bookingId)
        : await MeetingService.getStatus(userId, bookingId);
      res.set('Cache-Control', 'no-store').json({ success: true, data: result });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
      next(error);
    }
  }

  async join(req, res, next) {
    try {
      await MeetingService.joinMeeting(req.user.id, req.params.bookingId);
      res.sendStatus(204);
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
      next(error);
    }
  }

  /**
   * GET /api/meetings/:bookingId/token
   * Returns Agora RTC credentials to join a video session.
   */
  async getToken(req, res, next) {
    try {
      const result = await MeetingService.getToken(req.user.id, req.params.bookingId);
      res.set('Cache-Control', 'no-store').json({ success: true, data: result });
    } catch (error) {
      if (error.statusCode) {
        return res.status(error.statusCode).json({
          success: false,
          message: error.message,
        });
      }
      next(error);
    }
  }

  /**
   * PATCH /api/meetings/:bookingId/finish
   * Close the meeting when its mentor confirms it is finished.
   */
  async finish(req, res, next) {
    try {
      const result = await MeetingService.finishMeeting(req.user.id, req.params.bookingId);
      res.json({ success: true, data: result });
    } catch (error) {
      if (error.statusCode) {
        return res.status(error.statusCode).json({
          success: false,
          message: error.message,
        });
      }
      next(error);
    }
  }

  async closeExpired(req, res, next) {
    try {
      const result = await MeetingService.closeExpiredMeeting(req.user.id, req.params.bookingId);
      res.json({ success: true, data: result });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
      next(error);
    }
  }
}

export default new MeetingController();
