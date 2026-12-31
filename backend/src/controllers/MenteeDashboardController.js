import menteeDashboardService from '../services/MenteeDashboardService.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { recordExperienceError } from '../observability/userExperienceMetrics.js';

// Suggestions are optional. A slow ranking query must not hide a meeting link.
async function recommendations(menteeId, res) {
  let timer;
  try {
    const recommendedMentors = await Promise.race([
      menteeDashboardService.getRecommendedMentors(menteeId),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Recommendations timed out')), 1_500);
      }),
    ]);
    return { recommendedMentors };
  } catch (error) {
    recordExperienceError(res, error);
    return { recommendedMentors: [], recommendationsUnavailable: true };
  } finally {
    clearTimeout(timer);
  }
}

class MenteeDashboardController {
  async getDashboardData(req, res) {
    try {
      const menteeId = req.user.id;

      const [sessionsData, suggestions] = await Promise.all([
        menteeDashboardService.getSessions(menteeId),
        recommendations(menteeId, res),
      ]);

      return res.status(200).json(
        new ApiResponse(200, 'Dashboard data fetched successfully', {
          viewerId: menteeId,
          stats: sessionsData.stats,
          upcomingSessions: sessionsData.upcomingSessions,
          ...suggestions,
        })
      );
    } catch (error) {
      recordExperienceError(res, error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch dashboard data',
      });
    }
  }
}

export default new MenteeDashboardController();
