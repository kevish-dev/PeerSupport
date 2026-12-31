import mentorBookingService from '../services/MentorBookingService.js';
import walletService from '../services/WalletService.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { recordExperienceError } from '../observability/userExperienceMetrics.js';

const getStatusCode = (error) => {
  if (error?.statusCode) return error.statusCode;
  if (error?.name === 'ZodError') return 400;
  return 500;
};

const sendBookingError = (res, error) => {
  recordExperienceError(res, error);
  return res.status(getStatusCode(error)).json({ success: false, message: error.message });
};

class MentorBookingController {
  async getDashboardStats(req, res) {
    try {
      const stats = await mentorBookingService.getDashboardStats(req.user.mentorProfileId);
      return res.status(200).json(new ApiResponse(200, 'Dashboard stats fetched', { stats }));
    } catch (error) {
      return sendBookingError(res, error);
    }
  }

  async listMentees(req, res) {
    try {
      const mentees = await mentorBookingService.listMentees(req.user.mentorProfileId);
      return res.status(200).json(new ApiResponse(200, 'Mentees fetched', { mentees }));
    } catch (error) {
      return sendBookingError(res, error);
    }
  }

  async listBookingsForMentee(req, res) {
    try {
      const bookings = await mentorBookingService.listBookingsForMentee(
        req.user.mentorProfileId,
        req.params.menteeId
      );
      return res.status(200).json(new ApiResponse(200, 'Bookings fetched', { bookings }));
    } catch (error) {
      return sendBookingError(res, error);
    }
  }

  async getEarnings(req, res) {
    try {
      const [totals, wallet] = await Promise.all([
        mentorBookingService.getEarnings(req.user.mentorProfileId),
        walletService.getWallet(req.user.id),
      ]);
      const earnings = { ...totals, availableForPayout: wallet.withdrawableBalance, pendingAmount: wallet.pendingBalance };
      return res.status(200).json(new ApiResponse(200, 'Earnings fetched', { earnings }));
    } catch (error) {
      return sendBookingError(res, error);
    }
  }

  async getSessions(req, res) {
    try {
      if (req.query.view === 'upcoming') {
        const upcomingSessions = await mentorBookingService.getUpcomingSessions(req.user.mentorProfileId);
        return res.status(200).json(new ApiResponse(200, 'Upcoming sessions fetched', { upcomingSessions }));
      }
      const { month, year } = req.query;
      const data = await mentorBookingService.getSessions(
        req.user.mentorProfileId,
        { month, year }
      );
      return res.status(200).json(new ApiResponse(200, 'Sessions fetched', data));
    } catch (error) {
      return sendBookingError(res, error);
    }
  }
}

export default new MentorBookingController();
