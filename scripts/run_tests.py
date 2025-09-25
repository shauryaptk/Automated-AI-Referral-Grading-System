import subprocess
import sys
import os

def run_tests():

    os.environ['PYTHONPATH'] = '/app/src'
    
    test_commands = [
        # Run all tests
        ['python', '-m', 'pytest', '/app/tests/', '-v'],
        # Alternative if pytest is installed differently
        ['pytest', '/app/tests/', '-v'],
        # With coverage if available
        ['python', '-m', 'pytest', '/app/tests/', '-v', '--cov=/app/src'],
    ]
    
    print("🧪 Running tests in Docker environment...")
    print(f"Python path: {sys.path}")
    print(f"Current working directory: {os.getcwd()}")
    print(f"PYTHONPATH: {os.environ.get('PYTHONPATH', 'Not set')}")
    
    for i, cmd in enumerate(test_commands):
        try:
            print(f"\n📋 Attempting command {i+1}: {' '.join(cmd)}")
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
            
            if result.returncode == 0:
                print("✅ Tests completed successfully!")
                print("\n" + "="*50)
                print("STDOUT:")
                print(result.stdout)
                if result.stderr:
                    print("\nSTDERR:")
                    print(result.stderr)
                return 0
            else:
                print(f"❌ Command failed with return code {result.returncode}")
                if result.stderr:
                    print("STDERR:", result.stderr)
                if i == len(test_commands) - 1:  # Last command
                    print("STDOUT:", result.stdout)
                    
        except subprocess.TimeoutExpired:
            print(f"⏰ Command {i+1} timed out after 300 seconds")
        except FileNotFoundError as e:
            print(f"🚫 Command {i+1} failed: {e}")
        except Exception as e:
            print(f"💥 Unexpected error with command {i+1}: {e}")
    
    print("\n❌ All test commands failed")
    return 1

def run_specific_test(test_path):
    """Run a specific test file or test function"""
    cmd = ['python', '-m', 'pytest', f'/app/tests/{test_path}', '-v']
    print(f"🎯 Running specific test: {test_path}")
    
    try:
        result = subprocess.run(cmd, timeout=300)
        return result.returncode
    except Exception as e:
        print(f"💥 Failed to run specific test: {e}")
        return 1

if __name__ == "__main__":
    # Check if specific test file is requested
    if len(sys.argv) > 1:
        test_path = sys.argv[1]
        exit_code = run_specific_test(test_path)
    else:
        exit_code = run_tests()
    
    sys.exit(exit_code)