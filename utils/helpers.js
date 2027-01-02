const jwt = require('jsonwebtoken');
const { JWT } = require('../config/constants');
const { DEFAULT_STUDENT_MENUS } = require('./studentMenuCatalog');
const { buildStudentNav } = require('./studentMenuTree');
const { getQuestionPaperInstructions } = require('./questionPaperInstructions');

const generateToken = (userId) => {
  return jwt.sign({ userId }, JWT.SECRET, { expiresIn: JWT.EXPIRES_IN });
};

const generateRefreshToken = (userId) => {
  return jwt.sign({ userId }, JWT.SECRET, { expiresIn: JWT.REFRESH_EXPIRES_IN });
};

const getMenuItems = (user, configuredOptionalSubjects = []) => {
  const commonItems = [
    { name: 'Dashboard', path: '/dashboard', icon: 'dashboard' }
  ];

  const role = user.role;

  // Admin menu (no type needed)
  if (role === 'admin') {
    return [
      ...commonItems,
      

      {
        name: 'Mentorship Course',
        path: '',
        icon: 'school',
        children: [
          {
            name: 'Prelims Examination',
            path: '',
            icon: 'quiz',
            children: [
              { name: 'Manage Tests', path: '/manage-tests', icon: 'settings' },

              { name: 'Results & Analytics', path: '/admin-results', icon: 'analytics' },

              { name: 'Pre Resources Directory', path: '/directory-master', icon: 'library_books' },

              { name: 'Prelims Meeting', path: '/meeting-admin', icon: 'groups' }
            ]
          },
          {
            name: 'Mains Section',
            path: '',
            icon: 'edit_note',
            children: [
              { name: 'Mains Test Series', path: '/mains-test-series', icon: 'description' },

              { name: 'Answer Writing', path: '/answer-writing', icon: 'fact_check' },

              { name: 'Mains Resources Directory', path: '/mains-directory-master', icon: 'library_books' },

              { name: 'Mains Meeting', path: '/mains-meeting-admin', icon: 'groups' }
            ]
          }
        ]
      },
      {
        name: 'Test Series',
        path: '',
        icon: 'edit_note',
        children: [
           { name: 'Prelims Test Series', path: '/prelims-test-series', icon: 'description' },

           { name: 'Mains Test Series', path: '/mains-test-series', icon: 'description' }
           
         ]
      },


      {
        name: 'Exam Journey Managment',
        path: '',
        icon: 'school',
        children: [
           { name: 'Manage Exams', path: '/manage-exams', icon: 'school' },

           { name: 'Manage Programs', path: '/manage-program', icon: 'school' },

           { name: 'Manage Plans', path: '/manage-plans', icon: 'payments' },

            { name: 'Manage Batches', path: '/manage-batches', icon: 'layers' },

            { name: 'Mentorship Plans', path: '/admin-mentorship', icon: 'groups' },

            { name: 'Program FAQs', path: '/program-faqs', icon: 'help' },

            { name: 'Plan Benefits', path: '/support-features', icon: 'support_agent' }
        ]
      },

      { name: 'Syllabus Master', path: '/syllabus-master', icon: 'menu_book' },

      
      {
        name: 'Quiz,DemoTest',
        path: '',
        icon: 'language',
        children: [
           { name: 'Daily Quiz', path: '/quizzes', icon: 'fact_check' },

           { name: 'Demo Test', path: '/demo-test-admin', icon: 'quiz' }
        ] 
      },

       { name: 'Study Module', path: '/study-module', icon: 'fact_check' },  

       { name: 'Free Resource', path: '/free-resource-admin', icon: 'inventory_2' }, 


     
      { name: 'Push Notifications', path: '/notifications', icon: 'notifications' },

      { name: 'Live Exam Monitoring', path: '/exam-monitoring', icon: 'videocam' },
      
      
      {
        name: 'Website Page Manage',
        path: '',
        icon: 'language',
        children: [
           { name: 'Manage Announcement', path: '/announcement-master', icon: 'campaign' },

           { name: 'Manage News', path: '/simple-news-admin', icon: 'newspaper' },

           { name: 'Live Content', path: '/live-content-admin', icon: 'live_tv' },

           { name: 'Testimonials', path: '/testimonials', icon: 'format_quote' },
          
           { name: 'Manage Coupon', path: '/manage-coupon', icon: 'fact_check' },

           { name: 'App Settings', path: '/app-settings', icon: 'phone_android' },
          
           { name: 'Careers', path: '/careers', icon: 'work' },

           { name: 'Student Menu', path: '/student-menu', icon: 'menu' }
             
        ] 
      },
     
      
      
      { name: 'Live Tests', path: '/live-test', icon: 'description' },
     

     
       { name: 'Support Tickets', path: '/support-tickets', icon: 'support' },
    ];
  }

  if (role === 'student') {
    return buildStudentNav(DEFAULT_STUDENT_MENUS, user, configuredOptionalSubjects);
  }

  return commonItems;
};

const calculateRanking = (results, studentId) => {
  if (!results || !Array.isArray(results) || results.length === 0) {
    return { rank: 1, totalStudents: 0 };
  }

  // Create a copy to avoid mutating the original array
  const resultsCopy = [...results];
  
  // Sort by score (descending) and then by submission time (ascending - earlier submissions get better rank)
  const sortedResults = resultsCopy.sort((a, b) => {
    // First sort by score (descending)
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    // If scores are equal, sort by submission time (earlier first)
    return new Date(a.submittedAt) - new Date(b.submittedAt);
  });

  console.log('📊 Ranking Calculation:', {
    totalResults: sortedResults.length,
    studentId: studentId.toString(),
    sortedScores: sortedResults.map(r => ({ score: r.score, student: r.student._id.toString() }))
  });

  // Find the student's rank (1-based index)
  const rankIndex = sortedResults.findIndex(result => {
    const student = result.student;
    // Handle both populated student object and student ID string
    if (student && typeof student === 'object' && student._id) {
      return student._id.toString() === studentId.toString();
    } else {
      return student.toString() === studentId.toString();
    }
  });

  const rank = rankIndex >= 0 ? rankIndex + 1 : sortedResults.length + 1;

  console.log('🎯 Final Rank:', { rank, totalStudents: sortedResults.length });

  return {
    rank: rank,
    totalStudents: sortedResults.length
  };
};

const formatTestForStudent = (test, instructionConfig) => ({
  _id: test._id,
  title: test.title,
  titleHi: test.titleHi,
  description: test.description,
  descriptionHi: test.descriptionHi,
  startTime: test.startTime,
  endTime: test.endTime,
  duration: test.duration,
  marksPerQuestion: test.marksPerQuestion,
  negativeMarks: test.negativeMarks,
  totalQuestions: test.questions.length,
  totalMarks: test.totalMarks, // Use the virtual property
  status: test.status,
  introPage: test.introPage,
  introPageHi: test.introPageHi,
  questionPaperInstructions: getQuestionPaperInstructions(test.questions.length, instructionConfig),
  introFontSize: test.introFontSize,
  examName: test.examName || '',
  paper: test.paper || '',
  subject: test.subject || '',
  qbankKind: test.qbankKind,
  optionalSubject: test.optionalSubject,
  questionPaperPDF: test.questionPaperPDF || '',
  questionPaperPDFHi: test.questionPaperPDFHi || '',
  questionUids: Array.isArray(test.questionUids) ? test.questionUids : [],
  questions: (Array.isArray(test.questions) ? test.questions : []).map((question) => {
    const text = question?.question || {};
    return {
      uid: question.uid,
      questionText: text.english || question.en || '',
      questionTextHi: text.hindi || question.hi || ''
    };
  })
});

module.exports = {
  generateToken,
  generateRefreshToken,
  getMenuItems,
  calculateRanking,
  formatTestForStudent
};
